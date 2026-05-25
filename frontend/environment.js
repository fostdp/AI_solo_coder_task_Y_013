class Environment {
    constructor(options = {}) {
        this.temperature = options.temperature ?? 20;
        this.humidity = options.humidity ?? 60;
        this.pressure = options.pressure ?? 1013.25;
        this.surfaceRoughness = options.surfaceRoughness ?? 0.6;
        
        this.updateInterval = options.updateInterval ?? 100;
        this.lastUpdateTime = 0;
        
        this.dewPoint = 0;
        this.saturationVaporPressure = 0;
        this.actualVaporPressure = 0;
        this.surfaceTension = 0;
        this.superSaturation = 0;
        this.condensationState = 'stable';
        
        this.condensationHysteresis = new CondensationHysteresis({
            highThreshold: 1.0,
            lowThreshold: 0.3
        });
        
        this.nucleationHysteresis = new NucleationHysteresis({
            highThreshold: 1.5,
            lowThreshold: 0.5,
            minNucleationInterval: 500
        });
        
        this.superSaturationHistory = [];
        this.maxHistoryLength = 50;
        
        this.listeners = [];
        this.calculateDerivedProperties();
    }

    addListener(callback) {
        this.listeners.push(callback);
    }

    removeListener(callback) {
        this.listeners = this.listeners.filter(l => l !== callback);
    }

    notifyListeners() {
        this.listeners.forEach(callback => callback(this));
    }

    setTemperature(value) {
        this.temperature = value;
        this.calculateDerivedProperties();
        this.notifyListeners();
    }

    setHumidity(value) {
        this.humidity = value;
        this.calculateDerivedProperties();
        this.notifyListeners();
    }

    setSurfaceRoughness(value) {
        this.surfaceRoughness = value;
        this.calculateDerivedProperties();
        this.notifyListeners();
    }

    update(currentTime) {
        if (currentTime - this.lastUpdateTime < this.updateInterval) {
            return false;
        }
        this.lastUpdateTime = currentTime;
        this.calculateDerivedProperties();
        return true;
    }

    calculateDewPoint() {
        const T = this.temperature;
        const RH = this.humidity / 100;
        const a = 17.27;
        const b = 237.7;
        const alpha = (a * T) / (b + T) + Math.log(RH);
        return (b * alpha) / (a - alpha);
    }

    calculateSaturationVaporPressure() {
        const T = this.temperature;
        const a = 6.112;
        const b = 17.67;
        const c = 243.5;
        return a * Math.exp((b * T) / (c + T));
    }

    calculateSurfaceTension() {
        const gamma0 = 75.6;
        const b = -0.152;
        const c = -0.00022;
        return gamma0 + b * this.temperature + c * this.temperature * this.temperature;
    }

    calculateCondensationState() {
        const result = this.condensationHysteresis.evaluateState(this.temperature, this.dewPoint);
        this.condensationState = result.state;
        return result;
    }

    calculateDerivedProperties() {
        this.dewPoint = this.calculateDewPoint();
        this.saturationVaporPressure = this.calculateSaturationVaporPressure();
        this.actualVaporPressure = this.saturationVaporPressure * (this.humidity / 100);
        this.surfaceTension = this.calculateSurfaceTension();
        this.superSaturation = Math.max(0, this.dewPoint - this.temperature);
        
        this.superSaturationHistory.push(this.superSaturation);
        if (this.superSaturationHistory.length > this.maxHistoryLength) {
            this.superSaturationHistory.shift();
        }
        
        this.calculateCondensationState();
    }

    getState() {
        return {
            temperature: this.temperature,
            humidity: this.humidity,
            pressure: this.pressure,
            dewPoint: this.dewPoint,
            saturationVaporPressure: this.saturationVaporPressure,
            actualVaporPressure: this.actualVaporPressure,
            surfaceTension: this.surfaceTension,
            superSaturation: this.superSaturation,
            condensationState: this.condensationState,
            surfaceRoughness: this.surfaceRoughness
        };
    }

    calculateNucleationProbability(hasDroplets = false) {
        const nucleationResult = this.nucleationHysteresis.shouldNucleate(
            this.superSaturation,
            hasDroplets ? 1 : 0
        );
        
        if (!nucleationResult.canNucleate) return 0;
        
        const roughnessFactor = this.surfaceRoughness / 0.5;
        const probability = this.nucleationHysteresis.getNucleationProbability(
            this.superSaturation,
            roughnessFactor
        );
        
        return probability;
    }

    getNucleationInfo(dropletCount = 0) {
        return this.nucleationHysteresis.shouldNucleate(this.superSaturation, dropletCount);
    }

    calculateGrowthRate() {
        return this.condensationHysteresis.getGrowthRate(0.05) * Math.max(0, this.superSaturation);
    }

    getSmoothedSuperSaturation(windowSize = 5) {
        const recent = this.superSaturationHistory.slice(-windowSize);
        if (recent.length === 0) return this.superSaturation;
        return recent.reduce((a, b) => a + b, 0) / recent.length;
    }

    resetHysteresis() {
        this.condensationHysteresis.reset();
        this.nucleationHysteresis.reset();
        this.superSaturationHistory = [];
    }

    getHysteresisStats() {
        return {
            condensation: this.condensationHysteresis.getStats(),
            nucleation: this.nucleationHysteresis.getStats()
        };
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
}
