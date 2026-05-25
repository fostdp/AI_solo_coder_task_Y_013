const assert = require('assert');
const http = require('http');

console.log('='.repeat(60));
console.log('🌐 露水凝结与蒸发模拟 - 后端API测试');
console.log('='.repeat(60));
console.log('');

const BASE_URL = 'localhost';
const PORT = 3000;

let passed = 0;
let failed = 0;
let serverAvailable = false;

function test(name, fn) {
    try {
        fn();
        console.log(`✅ PASS: ${name}`);
        passed++;
    } catch (error) {
        console.log(`❌ FAIL: ${name}`);
        console.log(`   ${error.message}`);
        failed++;
    }
}

function asyncTest(name, fn) {
    return async () => {
        try {
            await fn();
            console.log(`✅ PASS: ${name}`);
            passed++;
        } catch (error) {
            console.log(`❌ FAIL: ${name}`);
            console.log(`   ${error.message}`);
            failed++;
        }
    };
}

function request(path, method = 'GET', data = null) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: BASE_URL,
            port: PORT,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, data: JSON.parse(body) });
                } catch (e) {
                    resolve({ status: res.statusCode, data: body });
                }
            });
        });

        req.on('error', reject);
        
        if (data) {
            req.write(JSON.stringify(data));
        }
        req.end();
    });
}

async function checkServer() {
    try {
        await request('/api/params');
        serverAvailable = true;
        return true;
    } catch (e) {
        serverAvailable = false;
        return false;
    }
}

async function runTests() {
    console.log('🔍 检查后端服务器状态...');
    const isRunning = await checkServer();
    
    if (!isRunning) {
        console.log('⚠️  后端服务器未启动 (http://localhost:3000)');
        console.log('   请先启动服务器: cd backend && npm install && npm start');
        console.log('   跳过API测试...');
        console.log('');
        return;
    }
    
    console.log('✅ 后端服务器已连接');
    console.log('');

    console.log('📌 测试组 1: 环境参数API');
    console.log('-'.repeat(60));

    await asyncTest('GET /api/params 应返回成功响应', async () => {
        const result = await request('/api/params');
        assert.strictEqual(result.status, 200);
        assert.strictEqual(result.data.success, true);
    })();

    await asyncTest('POST /api/params 应成功保存参数', async () => {
        const result = await request('/api/params', 'POST', {
            temperature: 15.5,
            humidity: 75.0
        });
        assert.strictEqual(result.status, 200);
        assert.strictEqual(result.data.success, true);
        assert(result.data.id > 0, '应返回新记录ID');
    })();

    await asyncTest('保存参数后数据应可查询', async () => {
        const testTemp = 5.5 + Math.random() * 10;
        const testHumidity = 85.0 + Math.random() * 10;
        
        const postResult = await request('/api/params', 'POST', {
            temperature: testTemp,
            humidity: testHumidity
        });
        
        const getResult = await request('/api/params');
        assert(getResult.data.data.length > 0, '应有历史数据');
        
        const latest = getResult.data.data[0];
        approxEqual(latest.temperature, testTemp, 0.1, '温度数据不匹配');
        approxEqual(latest.humidity, testHumidity, 0.1, '湿度数据不匹配');
    })();

    console.log('');
    console.log('📌 测试组 2: 截图API - CRUD操作');
    console.log('-'.repeat(60));

    await asyncTest('POST /api/screenshots 应成功保存截图', async () => {
        const result = await request('/api/screenshots', 'POST', {
            image_data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            temperature: 10.0,
            humidity: 90.0,
            description: '测试截图'
        });
        assert.strictEqual(result.status, 200);
        assert.strictEqual(result.data.success, true);
        assert(result.data.id > 0, '应返回截图ID');
    })();

    await asyncTest('GET /api/screenshots 应返回截图列表', async () => {
        const result = await request('/api/screenshots');
        assert.strictEqual(result.status, 200);
        assert.strictEqual(result.data.success, true);
        assert(Array.isArray(result.data.data), '应返回数组');
    })();

    let savedScreenshotId = null;

    await asyncTest('GET /api/screenshots/:id 应返回单张截图', async () => {
        const postResult = await request('/api/screenshots', 'POST', {
            image_data: 'data:image/png;base64,test',
            temperature: 5.0,
            humidity: 95.0,
            description: '单张查询测试'
        });
        
        savedScreenshotId = postResult.data.id;
        
        const result = await request(`/api/screenshots/${savedScreenshotId}`);
        assert.strictEqual(result.status, 200);
        assert.strictEqual(result.data.success, true);
        assert.strictEqual(result.data.data.id, savedScreenshotId);
        approxEqual(result.data.data.temperature, 5.0, 0.1);
        approxEqual(result.data.data.humidity, 95.0, 0.1);
    })();

    await asyncTest('DELETE /api/screenshots/:id 应成功删除', async () => {
        if (!savedScreenshotId) {
            throw new Error('没有截图ID可删除');
        }
        
        const result = await request(`/api/screenshots/${savedScreenshotId}`, 'DELETE');
        assert.strictEqual(result.status, 200);
        assert.strictEqual(result.data.success, true);
    })();

    console.log('');
    console.log('📌 测试组 3: 截图时间序列连续性');
    console.log('-'.repeat(60));

    await asyncTest('连续保存的截图应按时间降序排列', async () => {
        const screenshots = [];
        
        for (let i = 0; i < 5; i++) {
            await new Promise(r => setTimeout(r, 100));
            
            const result = await request('/api/screenshots', 'POST', {
                image_data: `data:image/png;base64,test${i}`,
                temperature: 10 + i,
                humidity: 80 + i,
                description: `序列测试 ${i}`
            });
            
            screenshots.push({
                id: result.data.id,
                time: new Date()
            });
        }
        
        const getResult = await request('/api/screenshots');
        const list = getResult.data.data.slice(0, 5);
        
        assert(list.length >= 5, '应有至少5条截图记录');
        
        for (let i = 1; i < list.length; i++) {
            const prevTime = new Date(list[i-1].created_at).getTime();
            const currTime = new Date(list[i].created_at).getTime();
            assert(prevTime >= currTime, '时间戳应按降序排列');
        }
        
        console.log('   ✅ 时间序列验证: 按创建时间降序排列');
    })();

    await asyncTest('时间戳间隔应符合实际保存间隔', async () => {
        const ids = [];
        
        for (let i = 0; i < 3; i++) {
            const result = await request('/api/screenshots', 'POST', {
                image_data: `data:image/png;base64,timing${i}`,
                temperature: 20,
                humidity: 60,
                description: `时间间隔测试 ${i}`
            });
            ids.push(result.data.id);
            await new Promise(r => setTimeout(r, 150));
        }
        
        const getResult = await request('/api/screenshots');
        const list = getResult.data.data.slice(0, 3);
        
        for (let i = 1; i < list.length; i++) {
            const prevTime = new Date(list[i-1].created_at).getTime();
            const currTime = new Date(list[i].created_at).getTime();
            const diff = prevTime - currTime;
            
            assert(diff >= 100, `时间间隔 ${diff}ms 应大于100ms`);
            assert(diff < 500, `时间间隔 ${diff}ms 应小于500ms`);
        }
        
        console.log('   ✅ 时间间隔验证: 符合预期范围');
    })();

    await asyncTest('参数历史记录应保持时间连续性', async () => {
        const timestamps = [];
        
        for (let i = 0; i < 5; i++) {
            await request('/api/params', 'POST', {
                temperature: 10 + i * 2,
                humidity: 50 + i * 5
            });
            await new Promise(r => setTimeout(r, 50));
        }
        
        const result = await request('/api/params');
        const params = result.data.data;
        
        for (let i = 1; i < Math.min(5, params.length); i++) {
            const t1 = new Date(params[i-1].created_at).getTime();
            const t2 = new Date(params[i].created_at).getTime();
            assert(t1 >= t2, '参数历史应按时间降序排列');
        }
        
        console.log('   ✅ 参数历史时间顺序验证通过');
    })();

    console.log('');
    console.log('📌 测试组 4: 数据完整性验证');
    console.log('-'.repeat(60));

    await asyncTest('保存的环境参数应完整无丢失', async () => {
        const testData = { temperature: 12.34, humidity: 67.89 };
        
        await request('/api/params', 'POST', testData);
        
        const result = await request('/api/params');
        const latest = result.data.data[0];
        
        assert.strictEqual(typeof latest.id, 'number');
        assert.strictEqual(typeof latest.temperature, 'number');
        assert.strictEqual(typeof latest.humidity, 'number');
        assert(latest.created_at, '应有创建时间戳');
        approxEqual(latest.temperature, testData.temperature, 0.01);
        approxEqual(latest.humidity, testData.humidity, 0.01);
    })();

    await asyncTest('截图元数据应完整保存', async () => {
        const testData = {
            image_data: 'data:image/png;base64,metadatatest',
            temperature: 8.88,
            humidity: 88.88,
            description: '元数据完整性测试'
        };
        
        const postResult = await request('/api/screenshots', 'POST', testData);
        const getResult = await request(`/api/screenshots/${postResult.data.id}`);
        const saved = getResult.data.data;
        
        assert.strictEqual(saved.description, testData.description);
        approxEqual(saved.temperature, testData.temperature, 0.01);
        approxEqual(saved.humidity, testData.humidity, 0.01);
        assert.strictEqual(saved.image_data, testData.image_data);
        assert(saved.created_at, '应有创建时间戳');
    })();
}

function approxEqual(actual, expected, tolerance = 0.1, msg = '') {
    if (Math.abs(actual - expected) > tolerance) {
        throw new Error(`${msg} 期望 ${expected}, 实际 ${actual}, 误差 ${Math.abs(actual - expected)}`);
    }
}

async function main() {
    await runTests();
    
    console.log('');
    console.log('='.repeat(60));
    console.log(`📊 API测试结果: 通过 ${passed}/${passed + failed}`);
    console.log('='.repeat(60));
    
    module.exports = { passed, failed, serverAvailable };
}

main().catch(console.error);
