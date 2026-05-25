class SchmittTrigger {
    constructor(options = {}) {
        this.highThreshold = options.highThreshold ?? 1.0;
        this.lowThreshold = options.lowThreshold ?? 0.3;
        this.currentState = options.initialState ?? 'stable';
        this.history = [];
        this.maxHistoryLength = options.maxHistoryLength ?? 100;
        this.smoothingWindow = options.smoothingWindow ?? 3;
    }

    setState(newState) {
        const oldState = this.currentState;
        this.currentState = newState;
        this.history.push({
            from: oldState,
            to: newState,
            timestamp: Date.now()
        });
        if (this.history.length > this.maxHistoryLength) {
            this.history.shift();
        }
        return oldState !== newState;
    }

    evaluate(value, lowValue, highValue) {
        let newState;
        
        if (this.currentState === 'stable') {
            if (value <= lowValue) {
                newState = 'condensing';
            } else if (value >= highValue) {
                newState = 'evaporating';
            } else {
                newState = 'stable';
            }
        } else if (this.currentState === 'condensing') {
            if (value >= this.highThreshold) {
                newState = 'evaporating';
            } else if (value >= this.lowThreshold) {
                newState = 'stable';
            } else {
                newState = 'condensing';
            }
        } else if (this.currentState === 'evaporating') {
            if (value <= 0) {
                newState = 'condensing';
            } else if (value <= this.lowThreshold) {
                newState = 'stable';
            } else {
                newState = 'evaporating';
            }
        }

        const stateChanged = this.setState(newState);
        return {
            state: newState,
            changed: stateChanged,
            history: this.getRecentHistory(5)
        };
    }

    evaluateNucleation(superSaturation, hasDroplets = false) {
        const threshold = hasDroplets ? 0.8 : 1.5;
        const lowThreshold = threshold * 0.3;
        const highThreshold = threshold * 0.7;
        
        if (this.currentState === 'nucleating') {
            if (superSaturation < lowThreshold) {
                this.setState('idle');
            }
        } else {
            if (superSaturation >= highThreshold) {
                this.setState('nucleating');
            }
        }
        
        return {
            canNucleate: this.currentState === 'nucleating',
            state: this.currentState,
            threshold,
            superSaturation
        };
    }

    evaluateWithSmoothing(values, lowValue, highValue) {
        const recentValues = values.slice(-this.smoothingWindow);
        const smoothedValue = recentValues.reduce((a, b) => a + b, 0) / recentValues.length;
        return this.evaluate(smoothedValue, lowValue, highValue);
    }

    getRecentHistory(count = 10) {
        return this.history.slice(-count);
    }

    getStateChangeCount() {
        return this.history.length;
    }

    getTimeInCurrentState() {
        if (this.history.length === 0) {
            return Infinity;
        }
        const lastChange = this.history[this.history.length - 1];
        return Date.now() - lastChange.timestamp;
    }

    reset() {
        this.currentState = 'stable';
        this.history = [];
    }

    getStats() {
        const stateCounts = {};
        this.history.forEach(h => {
            stateCounts[h.to] = (stateCounts[h.to] || 0) + 1;
        });
        
        return {
            currentState: this.currentState,
            totalChanges: this.history.length,
            timeInCurrentState: this.getTimeInCurrentState(),
            stateCounts,
            thresholds: {
                high: this.highThreshold,
                low: this.lowThreshold
            }
        };
    }
}

class NucleationHysteresis extends SchmittTrigger {
    constructor(options = {}) {
        super({
            highThreshold: options.highThreshold ?? 1.5,
            lowThreshold: options.lowThreshold ?? 0.5,
            initialState: 'idle',
            maxHistoryLength: 200,
            smoothingWindow: 3
        });
        this.dropletCount = 0;
        this.lastNucleationTime = 0;
        this.minNucleationInterval = options.minNucleationInterval ?? 500;
    }

    shouldNucleate(superSaturation, dropletCount) {
        this.dropletCount = dropletCount;
        const now = Date.now();
        
        if (now - this.lastNucleationTime < this.minNucleationInterval) {
            return { canNucleate: false, reason: 'rate_limited' };
        }

        const thresholdFactor = dropletCount > 0 ? 0.6 : 1.0;
        const actualHighThreshold = this.highThreshold * thresholdFactor;
        const actualLowThreshold = this.lowThreshold * thresholdFactor;
        
        if (this.currentState === 'active') {
            if (superSaturation < actualLowThreshold) {
                this.setState('idle');
            }
        } else {
            if (superSaturation >= actualHighThreshold) {
                this.setState('active');
                this.lastNucleationTime = now;
            }
        }
        
        return {
            canNucleate: this.currentState === 'active',
            state: this.currentState,
            superSaturation,
            thresholdFactor,
            thresholds: {
                high: actualHighThreshold,
                low: actualLowThreshold
            }
        };
    }

    getNucleationProbability(superSaturation, roughnessFactor = 1.0) {
        const baseProbability = 0.15;
        const saturationFactor = Math.min(1.0, superSaturation / this.highThreshold);
        const probability = baseProbability * saturationFactor * roughnessFactor;
        return Math.max(0, Math.min(1, probability));
    }
}

class CondensationHysteresis extends SchmittTrigger {
    constructor(options = {}) {
        super({
            highThreshold: options.highThreshold ?? 1.0,
            lowThreshold: options.lowThreshold ?? 0.3,
            initialState: 'stable',
            maxHistoryLength: 100
        });
        this.temperatureDeviation = 0;
    }

    evaluateState(temperature, dewPoint) {
        this.temperatureDeviation = temperature - dewPoint;
        return this.evaluate(this.temperatureDeviation, 0, this.highThreshold);
    }

    getGrowthRate(baseRate = 0.05) {
        switch (this.currentState) {
            case 'condensing':
                return baseRate * 1.0;
            case 'evaporating':
                return -baseRate * 0.8;
            default:
                return 0;
        }
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        SchmittTrigger,
        NucleationHysteresis,
        CondensationHysteresis
    };
}
