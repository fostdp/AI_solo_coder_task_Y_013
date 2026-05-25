class DewSimulationApp {
    constructor() {
        this.canvas = document.getElementById('simulationCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        this.temperature = 20;
        this.humidity = 60;
        this.simulationSpeed = 1;
        this.isRunning = false;
        this.animationId = null;
        
        this.autoScreenshotEnabled = false;
        this.lastScreenshotTime = 0;
        this.screenshotFrameCount = 0;
        this.baseInterval = 300;
        this.minInterval = 50;
        this.maxInterval = 1000;
        
        this.lastTemp = this.temperature;
        this.lastHumidity = this.humidity;
        
        this.environment = new Environment({
            temperature: this.temperature,
            humidity: this.humidity
        });
        
        this.leafSurface = new LeafSurface(this.canvas);
        this.dropletManager = new DropletManager(this.canvas, this.leafSurface);
        
        this.initializeUI();
        this.updateCalculatedValues();
        this.draw();
    }

    initializeUI() {
        const tempSlider = document.getElementById('temperature');
        const humiditySlider = document.getElementById('humidity');
        const speedSlider = document.getElementById('simSpeed');
        const autoScreenshotToggle = document.getElementById('autoScreenshotToggle');

        tempSlider.addEventListener('input', (e) => {
            this.temperature = parseFloat(e.target.value);
            this.environment.setTemperature(this.temperature);
            document.getElementById('tempValue').textContent = this.temperature;
            this.updateCalculatedValues();
        });

        humiditySlider.addEventListener('input', (e) => {
            this.humidity = parseFloat(e.target.value);
            this.environment.setHumidity(this.humidity);
            document.getElementById('humidityValue').textContent = this.humidity;
            this.updateCalculatedValues();
        });

        speedSlider.addEventListener('input', (e) => {
            this.simulationSpeed = parseFloat(e.target.value);
            document.getElementById('speedValue').textContent = this.simulationSpeed.toFixed(1);
        });

        if (autoScreenshotToggle) {
            autoScreenshotToggle.addEventListener('change', (e) => {
                this.toggleAutoScreenshot(e.target.checked);
            });
        }

        document.getElementById('startBtn').addEventListener('click', () => this.start());
        document.getElementById('pauseBtn').addEventListener('click', () => this.pause());
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
        document.getElementById('saveParamsBtn').addEventListener('click', () => this.saveParams());
        document.getElementById('screenshotBtn').addEventListener('click', () => this.takeScreenshot());
        document.getElementById('loadParamsBtn').addEventListener('click', () => this.loadParams());
    }

    updateCalculatedValues() {
        const state = this.environment.getState();
        const nucleationInfo = this.environment.getNucleationInfo(this.dropletManager.getCount());

        document.getElementById('dewPoint').textContent = `${state.dewPoint.toFixed(1)}°C`;
        document.getElementById('surfaceTension').textContent = `${state.surfaceTension.toFixed(1)} mN/m`;

        const stateElement = document.getElementById('condensationState');
        stateElement.className = 'value';
        
        switch (state.condensationState) {
            case 'condensing':
                stateElement.textContent = '凝结中';
                stateElement.classList.add('status-condensing');
                break;
            case 'evaporating':
                stateElement.textContent = '蒸发中';
                stateElement.classList.add('status-evaporating');
                break;
            default:
                stateElement.textContent = '稳定';
                stateElement.classList.add('status-normal');
        }

        const intervalDisplay = document.getElementById('intervalDisplay');
        if (intervalDisplay) {
            const interval = this.calculateDynamicInterval();
            intervalDisplay.textContent = `${interval} ms`;
        }
    }

    start() {
        if (!this.isRunning) {
            this.isRunning = true;
            document.getElementById('startBtn').disabled = true;
            document.getElementById('pauseBtn').disabled = false;
            document.getElementById('statusText').textContent = '模拟运行中...';
            this.animate();
        }
    }

    pause() {
        if (this.isRunning) {
            this.isRunning = false;
            document.getElementById('startBtn').disabled = false;
            document.getElementById('pauseBtn').disabled = true;
            document.getElementById('statusText').textContent = '已暂停';
            if (this.animationId) {
                cancelAnimationFrame(this.animationId);
            }
        }
    }

    reset() {
        this.pause();
        this.dropletManager.reset();
        this.environment.resetHysteresis();
        this.lastScreenshotTime = 0;
        this.screenshotFrameCount = 0;
        
        this.temperature = 20;
        this.humidity = 60;
        this.environment.setTemperature(this.temperature);
        this.environment.setHumidity(this.humidity);
        
        document.getElementById('temperature').value = this.temperature;
        document.getElementById('humidity').value = this.humidity;
        document.getElementById('tempValue').textContent = this.temperature;
        document.getElementById('humidityValue').textContent = this.humidity;
        
        this.draw();
        this.updateCalculatedValues();
        document.getElementById('statusText').textContent = '已重置';
        this.updateDropletCount();
    }

    calculateDynamicInterval() {
        const dropletRate = this.dropletManager.getRateOfChange();
        const tempChange = Math.abs(this.temperature - this.lastTemp);
        const humidityChange = Math.abs(this.humidity - this.lastHumidity);
        
        const state = this.environment.getState().condensationState;
        let stateFactor = 1.0;
        if (state === 'condensing' || state === 'evaporating') {
            stateFactor = 0.3;
        }
        
        const rateFactor = Math.max(0.1, 1.0 - dropletRate * 0.5);
        const paramFactor = Math.max(0.2, 1.0 - (tempChange + humidityChange) * 5);
        
        let interval = this.baseInterval * Math.min(rateFactor, paramFactor, stateFactor);
        interval = Math.max(this.minInterval, Math.min(this.maxInterval, interval));
        
        this.lastTemp = this.temperature;
        this.lastHumidity = this.humidity;
        
        return Math.round(interval);
    }

    async autoScreenshotCheck() {
        if (!this.autoScreenshotEnabled) return;
        
        const now = Date.now();
        const interval = this.calculateDynamicInterval();
        
        if (now - this.lastScreenshotTime >= interval) {
            await this.autoSaveScreenshot();
            this.lastScreenshotTime = now;
        }
    }

    async autoSaveScreenshot() {
        try {
            const imageData = this.canvas.toDataURL('image/png');
            const state = this.environment.getState().condensationState;
            const rate = this.dropletManager.getRateOfChange();
            const interval = this.calculateDynamicInterval();
            
            const response = await fetch('http://localhost:3000/api/screenshots', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    image_data: imageData,
                    temperature: this.temperature,
                    humidity: this.humidity,
                    condensation_state: state,
                    change_rate: rate,
                    sampling_interval: interval,
                    description: `AUTO - ${state} - rate:${rate.toFixed(2)} - T=${this.temperature}°C, RH=${this.humidity}%`
                })
            });
            
            const result = await response.json();
            if (result.success) {
                this.screenshotFrameCount++;
            }
        } catch (error) {
        }
    }

    toggleAutoScreenshot(enabled) {
        this.autoScreenshotEnabled = enabled;
        this.lastScreenshotTime = Date.now();
        if (enabled) {
            document.getElementById('statusText').textContent = '动态采样已开启';
        } else {
            document.getElementById('statusText').textContent = `动态采样已关闭，共保存${this.screenshotFrameCount}帧`;
            this.screenshotFrameCount = 0;
        }
    }

    animate() {
        if (!this.isRunning) return;

        this.dropletManager.update(this.environment, this.simulationSpeed);
        this.draw();
        this.updateDropletCount();
        this.updateCalculatedValues();
        this.autoScreenshotCheck();

        this.animationId = requestAnimationFrame(() => this.animate());
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.leafSurface.draw();
        this.dropletManager.draw();
    }

    updateDropletCount() {
        document.getElementById('dropletCount').textContent = `水滴: ${this.dropletManager.getCount()}`;
    }

    async saveParams() {
        try {
            const response = await fetch('http://localhost:3000/api/params', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    temperature: this.temperature,
                    humidity: this.humidity
                })
            });
            
            const result = await response.json();
            if (result.success) {
                document.getElementById('statusText').textContent = '参数已保存';
                this.loadParams();
            }
        } catch (error) {
            console.error('保存参数失败:', error);
            document.getElementById('statusText').textContent = '保存失败 (后端未运行)';
        }
    }

    async loadParams() {
        try {
            const response = await fetch('http://localhost:3000/api/params');
            const result = await response.json();
            
            if (result.success && result.data.length > 0) {
                const historyList = document.getElementById('historyList');
                historyList.innerHTML = '';
                
                result.data.forEach(param => {
                    const item = document.createElement('div');
                    item.className = 'history-item';
                    const time = new Date(param.created_at).toLocaleTimeString();
                    item.innerHTML = `
                        <div class="temp-humidity">${param.temperature}°C / ${param.humidity}%</div>
                        <div class="time">${time}</div>
                    `;
                    item.addEventListener('click', () => {
                        this.temperature = param.temperature;
                        this.humidity = param.humidity;
                        this.environment.setTemperature(this.temperature);
                        this.environment.setHumidity(this.humidity);
                        document.getElementById('temperature').value = param.temperature;
                        document.getElementById('humidity').value = param.humidity;
                        document.getElementById('tempValue').textContent = param.temperature;
                        document.getElementById('humidityValue').textContent = param.humidity;
                        this.updateCalculatedValues();
                        document.getElementById('statusText').textContent = '已加载历史参数';
                    });
                    historyList.appendChild(item);
                });
            }
        } catch (error) {
            console.error('加载参数失败:', error);
        }
    }

    async takeScreenshot() {
        try {
            const imageData = this.canvas.toDataURL('image/png');
            const state = this.environment.getState().condensationState;
            
            const response = await fetch('http://localhost:3000/api/screenshots', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    image_data: imageData,
                    temperature: this.temperature,
                    humidity: this.humidity,
                    condensation_state: state,
                    description: `MANUAL - ${state} - T=${this.temperature}°C, RH=${this.humidity}%`
                })
            });
            
            const result = await response.json();
            if (result.success) {
                document.getElementById('statusText').textContent = '截图已保存';
                
                const link = document.createElement('a');
                link.download = `dew-simulation-${Date.now()}.png`;
                link.href = imageData;
                link.click();
            }
        } catch (error) {
            console.error('截图保存失败:', error);
            
            const link = document.createElement('a');
            link.download = `dew-simulation-${Date.now()}.png`;
            link.href = this.canvas.toDataURL('image/png');
            link.click();
            document.getElementById('statusText').textContent = '已下载截图 (未保存到数据库)';
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new DewSimulationApp();
});
