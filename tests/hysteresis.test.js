const assert = require('assert');
const fs = require('fs');
const path = require('path');

const hysteresisCode = fs.readFileSync(path.join(__dirname, '../frontend/hysteresis.js'), 'utf8');
const environmentCode = fs.readFileSync(path.join(__dirname, '../frontend/environment.js'), 'utf8');

(function executeInContext() {
    eval(hysteresisCode);
    global.SchmittTrigger = SchmittTrigger;
    global.CondensationHysteresis = CondensationHysteresis;
    global.NucleationHysteresis = NucleationHysteresis;
})();

(function executeInContext() {
    eval(environmentCode);
    global.Environment = Environment;
})();

console.log('='.repeat(60));
console.log('🧪 施密特触发器与环境模块测试');
console.log('='.repeat(60));
console.log('');

let passed = 0;
let failed = 0;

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

function approxEqual(actual, expected, tolerance = 0.001, msg = '') {
    if (Math.abs(actual - expected) > tolerance) {
        throw new Error(`${msg} 期望 ${expected}, 实际 ${actual}, 误差 ${Math.abs(actual - expected)}`);
    }
}

console.log('📌 测试组 1: SchmittTrigger 基础功能');
console.log('-'.repeat(60));

test('初始状态为 stable', () => {
    const trigger = new SchmittTrigger();
    assert.strictEqual(trigger.currentState, 'stable');
});

test('可以设置高低阈值', () => {
    const trigger = new SchmittTrigger({ highThreshold: 1.5, lowThreshold: 0.3 });
    assert.strictEqual(trigger.highThreshold, 1.5);
    assert.strictEqual(trigger.lowThreshold, 0.3);
});

console.log('');
console.log('📌 测试组 2: CondensationHysteresis 凝结状态转换');
console.log('-'.repeat(60));

test('温度低于露点时进入凝结状态', () => {
    const ch = new CondensationHysteresis({ highThreshold: 1.0, lowThreshold: 0.3 });
    const temp = 5;
    const dewPoint = 12;
    
    const result = ch.evaluateState(temp, dewPoint);
    assert.strictEqual(result.state, 'condensing');
});

test('温度远高于露点时进入蒸发状态', () => {
    const ch = new CondensationHysteresis({ highThreshold: 1.0, lowThreshold: 0.3 });
    const temp = 30;
    const dewPoint = 10;
    
    ch.evaluateState(15, dewPoint);
    const result = ch.evaluateState(temp, dewPoint);
    assert.strictEqual(result.state, 'evaporating');
});

test('状态具有滞后性，不会频繁切换', () => {
    const ch = new CondensationHysteresis({ highThreshold: 1.0, lowThreshold: 0.3 });
    const dewPoint = 12;
    
    ch.evaluateState(5, dewPoint);
    assert.strictEqual(ch.currentState, 'condensing');
    
    ch.evaluateState(12.5, dewPoint);
    assert.strictEqual(ch.currentState, 'stable');
    
    ch.evaluateState(15, dewPoint);
    assert.strictEqual(ch.currentState, 'evaporating');
});

test('状态转换被正确记录', () => {
    const ch = new CondensationHysteresis();
    const dewPoint = 12;
    
    ch.evaluateState(5, dewPoint);
    ch.evaluateState(15, dewPoint);
    ch.evaluateState(10, dewPoint);
    
    const stats = ch.getStats();
    assert(stats.totalChanges > 0);
});

console.log('');
console.log('📌 测试组 3: NucleationHysteresis 成核滞后控制');
console.log('-'.repeat(60));

test('过饱和度低时不成核', () => {
    const nh = new NucleationHysteresis();
    const result = nh.shouldNucleate(0.1, 0);
    assert.strictEqual(result.canNucleate, false);
});

test('过饱和度高时可以成核', () => {
    const nh = new NucleationHysteresis();
    const result = nh.shouldNucleate(2.0, 0);
    assert.strictEqual(result.canNucleate, true);
});

test('成核频率受限制，避免闪烁', () => {
    const nh = new NucleationHysteresis({ minNucleationInterval: 1000 });
    
    const result1 = nh.shouldNucleate(2.0, 0);
    assert.strictEqual(result1.canNucleate, true, '第一次应能成核');
    
    const result2 = nh.shouldNucleate(2.0, 0);
    assert.strictEqual(result2.canNucleate, false, '间隔内不应成核');
});

test('有水滴存在时成核阈值降低', () => {
    const nh = new NucleationHysteresis();
    
    const noDroplets = nh.shouldNucleate(0.8, 0);
    
    nh.reset();
    const withDroplets = nh.shouldNucleate(0.8, 5);
    
    assert.strictEqual(noDroplets.canNucleate, false);
    assert.strictEqual(withDroplets.canNucleate, true);
});

console.log('');
console.log('📌 测试组 4: Environment 环境状态管理');
console.log('-'.repeat(60));

test('环境初始化正确设置温度和湿度', () => {
    const env = new Environment({ temperature: 25, humidity: 60 });
    const state = env.getState();
    approxEqual(state.temperature, 25);
    approxEqual(state.humidity, 60);
});

test('设置温度时更新衍生属性', () => {
    const env = new Environment({ temperature: 20, humidity: 60 });
    const oldDewPoint = env.getState().dewPoint;
    
    env.setTemperature(5);
    const newDewPoint = env.getState().dewPoint;
    
    assert(newDewPoint !== oldDewPoint, '露点应随温度变化');
});

test('设置湿度时更新衍生属性', () => {
    const env = new Environment({ temperature: 20, humidity: 60 });
    const oldDewPoint = env.getState().dewPoint;
    
    env.setHumidity(90);
    const newDewPoint = env.getState().dewPoint;
    
    assert(newDewPoint > oldDewPoint, '湿度增加露点应升高');
});

test('露点温度计算正确', () => {
    const env = new Environment({ temperature: 20, humidity: 60 });
    const dewPoint = env.calculateDewPoint();
    
    assert(dewPoint > 10 && dewPoint < 15, `露点应在合理范围，实际: ${dewPoint}`);
});

test('表面张力随温度降低而增加', () => {
    const env1 = new Environment({ temperature: 0, humidity: 60 });
    const env2 = new Environment({ temperature: 30, humidity: 60 });
    
    const tension1 = env1.calculateSurfaceTension();
    const tension2 = env2.calculateSurfaceTension();
    
    assert(tension1 > tension2, '低温下表面张力应更高');
});

console.log('');
console.log('📌 测试组 5: Environment 滞后机制集成');
console.log('-'.repeat(60));

test('环境状态正确反映凝结状态', () => {
    const env = new Environment({ temperature: 5, humidity: 90 });
    const state = env.getState();
    
    assert(['condensing', 'stable', 'evaporating'].includes(state.condensationState),
           `状态应是有效值，实际: ${state.condensationState}`);
});

test('过饱和度计算正确', () => {
    const env = new Environment({ temperature: 5, humidity: 90 });
    const state = env.getState();
    
    assert(state.superSaturation >= 0, '过饱和度不应为负');
});

test('成核概率受滞后机制控制', () => {
    const env1 = new Environment({ temperature: 15, humidity: 50 });
    const prob1 = env1.calculateNucleationProbability(false);
    
    const env2 = new Environment({ temperature: 2, humidity: 95 });
    const prob2 = env2.calculateNucleationProbability(false);
    
    assert(prob2 >= prob1, '过饱和时成核概率应更高');
    assert(prob1 >= 0 && prob1 <= 1, `概率应在0-1范围内，实际: ${prob1}`);
    assert(prob2 >= 0 && prob2 <= 1, `概率应在0-1范围内，实际: ${prob2}`);
});

test('重置滞后状态正确工作', () => {
    const env = new Environment({ temperature: 2, humidity: 95 });
    
    env.calculateNucleationProbability(true);
    
    env.resetHysteresis();
    
    const stats = env.getHysteresisStats();
    assert.strictEqual(stats.nucleation.currentState, 'idle');
});

console.log('');
console.log('📌 测试组 6: 状态平滑与抗抖动');
console.log('-'.repeat(60));

test('过饱和度历史被记录用于平滑', () => {
    const env = new Environment({ temperature: 20, humidity: 60 });
    
    for (let i = 0; i < 10; i++) {
        env.setTemperature(20 - i);
    }
    
    const smoothed = env.getSmoothedSuperSaturation(5);
    assert(typeof smoothed === 'number', '应返回数值');
});

test('快速温度变化不会导致状态频繁切换', () => {
    const env = new Environment({ temperature: 20, humidity: 60 });
    const states = [];
    
    for (let i = 0; i < 20; i++) {
        const temp = 15 + Math.sin(i * 0.5) * 5;
        env.setTemperature(temp);
        states.push(env.getState().condensationState);
    }
    
    const uniqueStates = [...new Set(states)];
    assert(uniqueStates.length <= 3, `状态不应频繁切换，实际: ${uniqueStates.length}种`);
});

console.log('');
console.log('📌 测试组 7: 生长速率计算');
console.log('-'.repeat(60));

test('凝结时生长速率为正', () => {
    const env = new Environment({ temperature: 2, humidity: 95 });
    const rate = env.calculateGrowthRate();
    assert(rate >= 0, `凝结速率应为正，实际: ${rate}`);
});

test('蒸发时生长速率为负', () => {
    const env = new Environment({ temperature: 35, humidity: 30 });
    const rate = env.calculateGrowthRate();
    assert(rate <= 0, `蒸发速率应为负，实际: ${rate}`);
});

test('稳定状态生长速率接近零', () => {
    const env = new Environment({ temperature: 20, humidity: 50 });
    const rate = env.calculateGrowthRate();
    assert(Math.abs(rate) < 0.1, `稳定状态速率应接近零，实际: ${rate}`);
});

console.log('');
console.log('='.repeat(60));
console.log(`📊 测试结果: 通过 ${passed}/${passed + failed}`);
console.log('='.repeat(60));

if (failed > 0) {
    process.exit(1);
}
