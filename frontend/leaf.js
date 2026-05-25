class LeafSurface {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = canvas.width;
        this.height = canvas.height;
        this.veins = [];
        this.microStructures = [];
        this.surfaceRoughness = 0.6;
        this.initializeSurface();
    }

    initializeSurface() {
        this.generateVeins();
        this.generateMicroStructures();
    }

    generateVeins() {
        const midX = this.width / 2;
        
        this.veins.push({
            type: 'main',
            points: this.generateVeinPoints(midX, 50, midX, this.height - 50, 8)
        });

        for (let i = 1; i <= 5; i++) {
            const y = 100 + i * 90;
            const leftLength = 150 + Math.random() * 100;
            const rightLength = 150 + Math.random() * 100;
            
            this.veins.push({
                type: 'secondary',
                points: this.generateVeinPoints(midX, y, midX - leftLength, y + 50, 5)
            });
            this.veins.push({
                type: 'secondary',
                points: this.generateVeinPoints(midX, y, midX + rightLength, y + 50, 5)
            });

            for (let j = 0; j < 2; j++) {
                const branchY = y + 30 + j * 25;
                this.veins.push({
                    type: 'tertiary',
                    points: this.generateVeinPoints(midX - 80, branchY, midX - 150 - Math.random() * 80, branchY + 20, 2)
                });
                this.veins.push({
                    type: 'tertiary',
                    points: this.generateVeinPoints(midX + 80, branchY, midX + 150 + Math.random() * 80, branchY + 20, 2)
                });
            }
        }
    }

    generateVeinPoints(startX, startY, endX, endY, subdivisions) {
        const points = [];
        for (let i = 0; i <= subdivisions; i++) {
            const t = i / subdivisions;
            const x = startX + (endX - startX) * t + (Math.random() - 0.5) * 10;
            const y = startY + (endY - startY) * t + (Math.random() - 0.5) * 5;
            points.push({ x, y });
        }
        return points;
    }

    generateMicroStructures() {
        for (let i = 0; i < 200; i++) {
            this.microStructures.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                type: Math.random() > 0.5 ? 'trichome' : 'pore',
                size: 2 + Math.random() * 4,
                orientation: Math.random() * Math.PI * 2
            });
        }

        for (let i = 0; i < 50; i++) {
            this.microStructures.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                type: 'bump',
                size: 5 + Math.random() * 8,
                height: 0.3 + Math.random() * 0.4
            });
        }
    }

    draw() {
        this.drawLeafBase();
        this.drawMicroStructures();
        this.drawVeins();
    }

    drawLeafBase() {
        const gradient = this.ctx.createRadialGradient(
            this.width / 2, this.height / 2, 50,
            this.width / 2, this.height / 2, 400
        );
        gradient.addColorStop(0, '#3d7a4d');
        gradient.addColorStop(0.5, '#2d6a3d');
        gradient.addColorStop(1, '#1d5a2d');

        this.ctx.fillStyle = gradient;
        this.ctx.beginPath();
        this.ctx.ellipse(this.width / 2, this.height / 2, 380, 280, 0, 0, Math.PI * 2);
        this.ctx.fill();

        this.addTextureNoise();
    }

    addTextureNoise() {
        const imageData = this.ctx.getImageData(0, 0, this.width, this.height);
        const data = imageData.data;

        for (let i = 0; i < data.length; i += 4) {
            const noise = (Math.random() - 0.5) * 20;
            data[i] = Math.max(0, Math.min(255, data[i] + noise));
            data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise * 0.5));
            data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise * 0.3));
        }

        this.ctx.putImageData(imageData, 0, 0);
    }

    drawVeins() {
        this.veins.forEach(vein => {
            if (vein.points.length < 2) return;

            this.ctx.beginPath();
            this.ctx.moveTo(vein.points[0].x, vein.points[0].y);

            for (let i = 1; i < vein.points.length; i++) {
                this.ctx.lineTo(vein.points[i].x, vein.points[i].y);
            }

            let lineWidth;
            let strokeStyle;

            switch (vein.type) {
                case 'main':
                    lineWidth = 6;
                    strokeStyle = 'rgba(60, 100, 70, 0.8)';
                    break;
                case 'secondary':
                    lineWidth = 3;
                    strokeStyle = 'rgba(70, 120, 80, 0.6)';
                    break;
                case 'tertiary':
                    lineWidth = 1.5;
                    strokeStyle = 'rgba(80, 140, 90, 0.5)';
                    break;
            }

            this.ctx.lineWidth = lineWidth;
            this.ctx.strokeStyle = strokeStyle;
            this.ctx.lineCap = 'round';
            this.ctx.stroke();
        });
    }

    drawMicroStructures() {
        this.microStructures.forEach(structure => {
            this.ctx.save();
            this.ctx.translate(structure.x, structure.y);

            switch (structure.type) {
                case 'trichome':
                    this.drawTrichome(structure);
                    break;
                case 'pore':
                    this.drawPore(structure);
                    break;
                case 'bump':
                    this.drawBump(structure);
                    break;
            }

            this.ctx.restore();
        });
    }

    drawTrichome(structure) {
        this.ctx.rotate(structure.orientation);
        this.ctx.beginPath();
        this.ctx.moveTo(0, 0);
        this.ctx.quadraticCurveTo(
            structure.size * 0.5, -structure.size * 0.5,
            0, -structure.size * 2
        );
        this.ctx.strokeStyle = 'rgba(150, 200, 160, 0.6)';
        this.ctx.lineWidth = 1;
        this.ctx.stroke();
    }

    drawPore(structure) {
        this.ctx.beginPath();
        this.ctx.ellipse(0, 0, structure.size, structure.size * 0.6, structure.orientation, 0, Math.PI * 2);
        this.ctx.fillStyle = 'rgba(40, 80, 50, 0.7)';
        this.ctx.fill();
        this.ctx.strokeStyle = 'rgba(100, 150, 110, 0.5)';
        this.ctx.lineWidth = 1;
        this.ctx.stroke();
    }

    drawBump(structure) {
        const gradient = this.ctx.createRadialGradient(
            -structure.size * 0.3, -structure.size * 0.3, 0,
            0, 0, structure.size
        );
        gradient.addColorStop(0, `rgba(150, 200, 160, ${structure.height * 0.5})`);
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

        this.ctx.beginPath();
        this.ctx.arc(0, 0, structure.size, 0, Math.PI * 2);
        this.ctx.fillStyle = gradient;
        this.ctx.fill();
    }

    getSurfaceRoughnessAt(x, y) {
        let roughness = 0.5;
        for (const structure of this.microStructures) {
            const dist = Math.sqrt((x - structure.x) ** 2 + (y - structure.y) ** 2);
            if (dist < structure.size * 2) {
                roughness += structure.height || 0.2;
            }
        }
        return Math.min(1, roughness);
    }
}
