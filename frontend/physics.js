class Physics {
    static lastState = 'stable';
    static HYSTERESIS_HIGH = 1.0;
    static HYSTERESIS_LOW = 0.3;

    static calculateDewPoint(temperature, relativeHumidity) {
        const T = temperature;
        const RH = relativeHumidity / 100;
        
        const a = 17.27;
        const b = 237.7;
        
        const alpha = (a * T) / (b + T) + Math.log(RH);
        const dewPoint = (b * alpha) / (a - alpha);
        
        return Math.round(dewPoint * 10) / 10;
    }

    static calculateSurfaceTension(temperature) {
        const gamma0 = 75.6;
        const b = -0.152;
        const c = -0.00022;
        
        const gamma = gamma0 + b * temperature + c * temperature * temperature;
        
        return Math.round(gamma * 10) / 10;
    }

    static calculateSaturationVaporPressure(temperature) {
        const T = temperature;
        const a = 6.112;
        const b = 17.67;
        const c = 243.5;
        
        const es = a * Math.exp((b * T) / (c + T));
        return es;
    }

    static calculateActualVaporPressure(temperature, relativeHumidity) {
        const es = this.calculateSaturationVaporPressure(temperature);
        return es * (relativeHumidity / 100);
    }

    static getCondensationState(temperature, relativeHumidity) {
        const dewPoint = this.calculateDewPoint(temperature, relativeHumidity);
        const tempDiff = temperature - dewPoint;
        
        if (this.lastState === 'condensing') {
            if (tempDiff > this.HYSTERESIS_HIGH) {
                this.lastState = 'evaporating';
            } else if (tempDiff > this.HYSTERESIS_LOW) {
                this.lastState = 'stable';
            }
        } else if (this.lastState === 'evaporating') {
            if (tempDiff <= 0) {
                this.lastState = 'condensing';
            } else if (tempDiff <= this.HYSTERESIS_LOW) {
                this.lastState = 'stable';
            }
        } else {
            if (tempDiff <= 0) {
                this.lastState = 'condensing';
            } else if (tempDiff > this.HYSTERESIS_HIGH) {
                this.lastState = 'evaporating';
            }
        }
        
        return this.lastState;
    }

    static calculateGrowthRate(temperature, relativeHumidity) {
        const dewPoint = this.calculateDewPoint(temperature, relativeHumidity);
        const state = this.getCondensationState(temperature, relativeHumidity);
        
        if (state === 'condensing') {
            const diff = Math.max(0, dewPoint - temperature);
            return Math.min(0.5, Math.max(0.02, diff * 0.08));
        } else if (state === 'evaporating') {
            const diff = Math.max(0, temperature - dewPoint);
            return -Math.min(0.2, Math.max(0.01, diff * 0.03));
        }
        
        return 0;
    }

    static checkNucleationProbability(temperature, relativeHumidity, surfaceRoughness, hasDroplets = false) {
        const dewPoint = this.calculateDewPoint(temperature, relativeHumidity);
        const state = this.getCondensationState(temperature, relativeHumidity);
        const superSaturation = Math.max(0, dewPoint - temperature);
        
        let threshold = hasDroplets ? 0.8 : 1.5;
        
        if (superSaturation < threshold * 0.3) return 0;
        
        const roughnessFactor = surfaceRoughness / 0.5;
        const probability = superSaturation * roughnessFactor * 0.15;
        
        return Math.min(1, Math.max(0, probability));
    }

    static calculateSurfaceArea(radius) {
        return 4 * Math.PI * radius * radius;
    }

    static calculateVolume(radius) {
        return (4 / 3) * Math.PI * Math.pow(radius, 3);
    }

    static calculateRadiusFromVolume(volume) {
        return Math.pow((3 * volume) / (4 * Math.PI), 1 / 3);
    }

    static resetHysteresis() {
        this.lastState = 'stable';
    }
}
