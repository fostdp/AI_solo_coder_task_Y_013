class DropletPhysics {
    constructor(droplet) {
        this.droplet = droplet;
        this.lastGrowthRate = 0;
        this.growthHistory = [];
    }

    updateFromEnvironment(environmentState, speed = 1) {
        const growthRate = environmentState.calculateGrowthRate 
            ? environmentState.calculateGrowthRate() * speed
            : this.calculateGrowthRateFromState(environmentState) * speed;

        this.lastGrowthRate = growthRate;
        this.growthHistory.push({ rate: growthRate, time: Date.now() });
        if (this.growthHistory.length > 10) this.growthHistory.shift();

        if (growthRate > 0) {
            this.grow(growthRate);
        } else {
            this.evaporate(growthRate);
        }

        this.droplet.age++;
        return growthRate;
    }

    calculateGrowthRateFromState(state) {
        if (state.condensationState === 'condensing') {
            return Math.min(0.5, Math.max(0.02, state.superSaturation * 0.08));
        } else if (state.condensationState === 'evaporating') {
            const diff = Math.max(0, state.temperature - state.dewPoint);
            return -Math.min(0.2, Math.max(0.01, diff * 0.03));
        }
        return 0;
    }

    grow(rate) {
        this.droplet.radius += rate;
        this.updateDerivedProperties();
    }

    evaporate(rate) {
        const effectiveRate = rate * Math.sqrt(this.droplet.radius / 5);
        this.droplet.radius += effectiveRate;
        this.updateDerivedProperties();
    }

    updateDerivedProperties() {
        this.droplet.surfaceArea = Environment.calculateSurfaceArea(this.droplet.radius);
        this.droplet.volume = Environment.calculateVolume(this.droplet.radius);
    }

    getAverageGrowthRate() {
        if (this.growthHistory.length === 0) return 0;
        return this.growthHistory.reduce((sum, h) => sum + h.rate, 0) / this.growthHistory.length;
    }

    shouldRemove(minRadius = 0.5) {
        return this.droplet.radius < minRadius;
    }

    canMergeWith(otherDroplet) {
        const dx = this.droplet.x - otherDroplet.x;
        const dy = this.droplet.y - otherDroplet.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        return distance < this.droplet.radius + otherDroplet.radius;
    }

    mergeWith(otherDroplet) {
        const totalVolume = this.droplet.volume + otherDroplet.volume;
        const newRadius = Environment.calculateRadiusFromVolume(totalVolume);
        
        const massRatio = this.droplet.volume / (this.droplet.volume + otherDroplet.volume);
        this.droplet.x = this.droplet.x * massRatio + otherDroplet.x * (1 - massRatio);
        this.droplet.y = this.droplet.y * massRatio + otherDroplet.y * (1 - massRatio);
        this.droplet.radius = newRadius;
        this.updateDerivedProperties();
        
        return this.droplet;
    }
}

class Droplet {
    constructor(x, y, initialRadius = 2) {
        this.x = x;
        this.y = y;
        this.radius = initialRadius;
        this.vx = 0;
        this.vy = 0;
        this.age = 0;
        this.contactAngle = Math.PI / 3;
        this.surfaceArea = Environment.calculateSurfaceArea(initialRadius);
        this.volume = Environment.calculateVolume(initialRadius);
        
        this.physics = new DropletPhysics(this);
    }

    update(environmentState, speed = 1) {
        return this.physics.updateFromEnvironment(environmentState, speed);
    }

    draw(ctx) {
        if (this.radius < 1) return;

        const gradient = ctx.createRadialGradient(
            this.x - this.radius * 0.3,
            this.y - this.radius * 0.3,
            0,
            this.x,
            this.y,
            this.radius
        );

        gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
        gradient.addColorStop(0.5, 'rgba(200, 240, 255, 0.7)');
        gradient.addColorStop(0.8, 'rgba(150, 220, 255, 0.5)');
        gradient.addColorStop(1, 'rgba(100, 180, 255, 0.2)');

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(
            this.x - this.radius * 0.3,
            this.y - this.radius * 0.3,
            this.radius * 0.25,
            0,
            Math.PI * 2
        );
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(
            this.x + this.radius * 0.2,
            this.y + this.radius * 0.1,
            this.radius * 0.1,
            0,
            Math.PI * 2
        );
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.fill();
    }

    contains(x, y) {
        const dist = Math.sqrt((x - this.x) ** 2 + (y - this.y) ** 2);
        return dist <= this.radius;
    }
}

class DropletManager {
    constructor(canvas, leafSurface) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.leafSurface = leafSurface;
        this.droplets = [];
        this.maxDroplets = 100;
        this.lastTotalRadius = 0;
        this.rateOfChange = 0;
    }

    spawn(x, y) {
        if (this.droplets.length >= this.maxDroplets) return null;
        
        const droplet = new Droplet(x, y, 1 + Math.random() * 2);
        this.droplets.push(droplet);
        return droplet;
    }

    update(environment, speed = 1) {
        const environmentState = environment.getState();
        const hasDroplets = this.droplets.length > 0;
        const nucleationProb = environment.calculateNucleationProbability(hasDroplets) * speed;

        let currentTotalRadius = 0;
        
        this.droplets.forEach(droplet => {
            droplet.physics.lastGrowthRate = environment.calculateGrowthRate() * speed;
            
            if (droplet.physics.lastGrowthRate > 0) {
                droplet.physics.grow(droplet.physics.lastGrowthRate);
            } else {
                droplet.physics.evaporate(droplet.physics.lastGrowthRate);
            }
            
            droplet.age++;
            currentTotalRadius += droplet.radius;
        });

        if (this.lastTotalRadius > 0) {
            this.rateOfChange = Math.abs(currentTotalRadius - this.lastTotalRadius);
        }
        this.lastTotalRadius = currentTotalRadius;

        this.droplets = this.droplets.filter(d => d.radius > 0.5);
        this.checkCoalescence();

        if (Math.random() < nucleationProb * 0.1) {
            const x = 100 + Math.random() * (this.canvas.width - 200);
            const y = 100 + Math.random() * (this.canvas.height - 200);
            const roughness = this.leafSurface.getSurfaceRoughnessAt(x, y);
            if (roughness > 0.5) {
                this.spawn(x, y);
            }
        }
    }

    checkCoalescence() {
        for (let i = 0; i < this.droplets.length; i++) {
            for (let j = i + 1; j < this.droplets.length; j++) {
                const d1 = this.droplets[i];
                const d2 = this.droplets[j];
                
                if (d1.physics.canMergeWith(d2)) {
                    d1.physics.mergeWith(d2);
                    this.droplets.splice(j, 1);
                    j--;
                }
            }
        }
    }

    getRateOfChange() {
        return this.rateOfChange;
    }

    draw() {
        this.droplets.sort((a, b) => a.radius - b.radius);
        this.droplets.forEach(droplet => droplet.draw(this.ctx));
    }

    reset() {
        this.droplets = [];
        this.lastTotalRadius = 0;
        this.rateOfChange = 0;
    }

    getCount() {
        return this.droplets.length;
    }

    getTotalVolume() {
        return this.droplets.reduce((sum, d) => sum + d.volume, 0);
    }

    getTotalSurfaceArea() {
        return this.droplets.reduce((sum, d) => sum + d.surfaceArea, 0);
    }
}
