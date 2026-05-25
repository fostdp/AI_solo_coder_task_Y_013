const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { CONFIG, DynamicSamplingStrategy } = require('./config');

const app = express();
const PORT = CONFIG.server.port;

app.use(cors(CONFIG.cors));
app.use(bodyParser.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '../frontend')));

const dbDir = path.join(__dirname, 'data');
if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
}

const dbPath = CONFIG.database.path;
const db = new Database(dbPath);

db.exec(`
    CREATE TABLE IF NOT EXISTS environment_params (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        temperature REAL NOT NULL,
        humidity REAL NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS screenshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        image_data TEXT NOT NULL,
        temperature REAL NOT NULL,
        humidity REAL NOT NULL,
        condensation_state TEXT,
        change_rate REAL,
        sampling_interval INTEGER,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sampling_stats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
        end_time DATETIME,
        total_samples INTEGER DEFAULT 0,
        avg_interval REAL,
        min_interval INTEGER,
        max_interval INTEGER
    );
`);

const samplingStrategy = new DynamicSamplingStrategy();
let lastParams = { temperature: 20, humidity: 60 };

app.get('/api/config', (req, res) => {
    try {
        res.json({
            success: true,
            data: {
                server: CONFIG.server,
                screenshot: CONFIG.screenshot,
                physics: CONFIG.physics
            }
        });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.get('/api/sampling/calculate', (req, res) => {
    try {
        const {
            temperature = 20,
            humidity = 60,
            dropletChangeRate = 0,
            condensationState = 'stable',
            hasDroplets = 'false'
        } = req.query;

        const temperatureChange = Math.abs(parseFloat(temperature) - lastParams.temperature);
        const humidityChange = Math.abs(parseFloat(humidity) - lastParams.humidity);

        lastParams = { temperature: parseFloat(temperature), humidity: parseFloat(humidity) };

        const interval = samplingStrategy.calculateInterval({
            temperatureChange,
            humidityChange,
            dropletChangeRate: parseFloat(dropletChangeRate),
            condensationState,
            hasDroplets: hasDroplets === 'true'
        });

        res.json({
            success: true,
            data: {
                interval,
                temperatureChange,
                humidityChange,
                dropletChangeRate: parseFloat(dropletChangeRate),
                condensationState
            }
        });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.post('/api/sampling/should-sample', (req, res) => {
    try {
        const {
            currentTime,
            temperature,
            humidity,
            dropletChangeRate = 0,
            condensationState = 'stable',
            hasDroplets = false
        } = req.body;

        const temperatureChange = Math.abs(temperature - lastParams.temperature);
        const humidityChange = Math.abs(humidity - lastParams.humidity);
        lastParams = { temperature, humidity };

        const result = samplingStrategy.shouldSample(
            currentTime || Date.now(),
            {
                temperatureChange,
                humidityChange,
                dropletChangeRate,
                condensationState,
                hasDroplets
            }
        );

        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.get('/api/sampling/stats', (req, res) => {
    try {
        const stats = samplingStrategy.getStats();
        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.post('/api/sampling/reset', (req, res) => {
    try {
        samplingStrategy.reset();
        lastParams = { temperature: 20, humidity: 60 };
        res.json({ success: true, message: 'Sampling strategy reset' });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.get('/api/params', (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const params = db.prepare('SELECT * FROM environment_params ORDER BY created_at DESC LIMIT ?').all(limit);
        res.json({ success: true, data: params });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.post('/api/params', (req, res) => {
    try {
        const { temperature, humidity } = req.body;
        const stmt = db.prepare('INSERT INTO environment_params (temperature, humidity) VALUES (?, ?)');
        const result = stmt.run(temperature, humidity);
        res.json({ success: true, id: result.lastInsertRowid });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.get('/api/screenshots', (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const screenshots = db.prepare(`
            SELECT id, temperature, humidity, condensation_state, 
                   change_rate, sampling_interval, description, created_at 
            FROM screenshots 
            ORDER BY created_at DESC 
            LIMIT ?
        `).all(limit);
        res.json({ success: true, data: screenshots });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.get('/api/screenshots/:id', (req, res) => {
    try {
        const { id } = req.params;
        const screenshot = db.prepare('SELECT * FROM screenshots WHERE id = ?').get(id);
        if (screenshot) {
            res.json({ success: true, data: screenshot });
        } else {
            res.json({ success: false, error: 'Screenshot not found' });
        }
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.post('/api/screenshots', (req, res) => {
    try {
        const {
            image_data,
            temperature,
            humidity,
            condensation_state = 'stable',
            change_rate = 0,
            sampling_interval = 300,
            description = ''
        } = req.body;

        const count = db.prepare('SELECT COUNT(*) as count FROM screenshots').get().count;
        if (count >= CONFIG.screenshot.maxScreenshots) {
            const oldest = db.prepare(`
                SELECT id FROM screenshots 
                ORDER BY created_at ASC 
                LIMIT ?
            `).all(count - CONFIG.screenshot.maxScreenshots + 1);
            
            oldest.forEach(row => {
                db.prepare('DELETE FROM screenshots WHERE id = ?').run(row.id);
            });
        }

        const stmt = db.prepare(`
            INSERT INTO screenshots 
            (image_data, temperature, humidity, condensation_state, change_rate, sampling_interval, description) 
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        const result = stmt.run(
            image_data,
            temperature,
            humidity,
            condensation_state,
            change_rate,
            sampling_interval,
            description
        );
        res.json({ success: true, id: result.lastInsertRowid });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.delete('/api/screenshots/:id', (req, res) => {
    try {
        const { id } = req.params;
        db.prepare('DELETE FROM screenshots WHERE id = ?').run(id);
        res.json({ success: true });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.delete('/api/screenshots', (req, res) => {
    try {
        db.exec('DELETE FROM screenshots');
        samplingStrategy.reset();
        res.json({ success: true, message: 'All screenshots deleted' });
    } catch (error) {
        res.json({ success: false, error: error.message });
    }
});

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        timestamp: Date.now(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        samplingStats: samplingStrategy.getStats()
    });
});

process.on('SIGINT', () => {
    console.log('Closing database connection...');
    db.close();
    process.exit(0);
});

app.listen(PORT, () => {
    console.log(`🌊 露水凝结模拟服务器启动成功`);
    console.log(`📍 服务器地址: http://localhost:${PORT}`);
    console.log(`📊 健康检查: http://localhost:${PORT}/api/health`);
    console.log(`⚙️  动态采样: 已启用`);
    console.log('');
});
