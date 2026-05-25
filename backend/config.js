const path = require('path');

const CONFIG = {
    server: {
        port: process.env.PORT || 3000,
        host: process.env.HOST || 'localhost'
    },

    database: {
        path: path.join(__dirname, 'data', 'simulation.db'),
        options: {
            verbose: console.log
        }
    },

    screenshot: {
        autoSampling: {
            enabled: true,
            minIntervalMs: 50,
            maxIntervalMs: 2000,
            baseIntervalMs: 300,
            
            thresholds: {
                highChange: 2.0,
                mediumChange: 0.5,
                lowChange: 0.1
            },
            
            factors: {
                stateCondensing: 0.3,
                stateEvaporating: 0.3,
                stateStable: 1.0,
                highChange: 0.1,
                mediumChange: 0.5,
                lowChange: 1.0
            }
        },

        maxScreenshots: 1000,
        maxImageSizeBytes: 5 * 1024 * 1024,
        cleanupOnStartup: false
    },

    physics: {
        hysteresis: {
            highThreshold: 1.0,
            lowThreshold: 0.3
        },
        nucleation: {
            baseProbability: 0.15,
            roughnessFactor: 0.5,
            thresholdWithDroplets: 0.8,
            thresholdWithoutDroplets: 1.5
        }
    },

    rateLimiting: {
        windowMs: 60 * 1000,
        maxRequests: 100
    },

    cors: {
        origin: '*',
        methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization']
    }
};

class DynamicSamplingStrategy {
    constructor(config = CONFIG.screenshot.autoSampling) {
        this.config = config;
        this.lastSampleTime = 0;
        this.sampleCount = 0;
    }

    calculateInterval(params) {
        const {
            temperatureChange = 0,
            humidityChange = 0,
            dropletChangeRate = 0,
            condensationState = 'stable',
            hasDroplets = false
        } = params;

        const totalChange = Math.abs(temperatureChange) + Math.abs(humidityChange) + dropletChangeRate;
        
        let changeFactor = this.config.factors.stateStable;
        
        if (totalChange >= this.config.thresholds.highChange) {
            changeFactor = this.config.factors.highChange;
        } else if (totalChange >= this.config.thresholds.mediumChange) {
            changeFactor = this.config.factors.mediumChange;
        } else if (totalChange >= this.config.thresholds.lowChange) {
            changeFactor = this.config.factors.lowChange;
        }

        let stateFactor = this.config.factors.stateStable;
        if (condensationState === 'condensing') {
            stateFactor = this.config.factors.stateCondensing;
        } else if (condensationState === 'evaporating') {
            stateFactor = this.config.factors.stateEvaporating;
        }

        const dropletsFactor = hasDroplets ? 0.8 : 1.0;
        
        let interval = this.config.baseIntervalMs * Math.min(changeFactor, stateFactor, dropletsFactor);
        
        interval = Math.max(
            this.config.minIntervalMs,
            Math.min(this.config.maxIntervalMs, interval)
        );

        return Math.round(interval);
    }

    shouldSample(currentTime, params) {
        const interval = this.calculateInterval(params);
        const elapsed = currentTime - this.lastSampleTime;
        
        if (elapsed >= interval) {
            this.lastSampleTime = currentTime;
            this.sampleCount++;
            return {
                shouldSample: true,
                interval: interval,
                params: params
            };
        }
        
        return {
            shouldSample: false,
            interval: interval,
            nextSampleIn: interval - elapsed
        };
    }

    reset() {
        this.lastSampleTime = 0;
        this.sampleCount = 0;
    }

    getStats() {
        return {
            sampleCount: this.sampleCount,
            lastSampleTime: this.lastSampleTime,
            config: this.config
        };
    }
}

module.exports = {
    CONFIG,
    DynamicSamplingStrategy
};
