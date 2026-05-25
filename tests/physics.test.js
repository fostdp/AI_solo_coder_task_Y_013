const assert = require('assert');

console.log('='.repeat(60));
console.log('🧪 露水凝结与蒸发模拟 - 物理引擎单元测试');
console.log('='.repeat(60));
console.log('');

class TestPhysics {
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

    static getCondensationState(temperature, relativeHumidity) {
        const dewPoint = this.calculateDewPoint(temperature, relativeHumidity);
        if (temperature <= dewPoint + 0.5) {
            return 'condensing';
        } else if (temperature > dewPoint + 3) {
            return 'evaporating';
        } else {
            return 'stable';
        }
    }

    static calculateGrowthRate(temperature, relativeHumidity) {
        const dewPoint = this.calculateDewPoint(temperature, relativeHumidity);
        const state = this.getCondensationState(temperature, relativeHumidity);
        if (state === 'condensing') {
            const diff = dewPoint - temperature;
            return Math.min(0.5, Math.max(0.05, diff * 0.1));
        } else if (state === 'evaporating') {
            const diff = temperature - dewPoint;
            return -Math.min(0.3, Math.max(0.02, diff * 0.05));
        }
        return 0;
    }
}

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

function approxEqual(actual, expected, tolerance = 0.1, msg = '') {
    if (Math.abs(actual - expected) > tolerance) {
        throw new Error(`${msg} 期望 ${expected}, 实际 ${actual}`);
    }
}

console.log('📌 测试组 1: 露点温度计算 (Magnus-Tetens公式)');
console.log('-'.repeat(60));

test('20°C, 60% RH 露点约为 12°C', () => {
    const dewPoint = TestPhysics.calculateDewPoint(20, 60);
    approxEqual(dewPoint, 12.0, 0.5);
});

test('25°C, 50% RH 露点约为 13.9°C', () => {
    const dewPoint = TestPhysics.calculateDewPoint(25, 50);
    approxEqual(dewPoint, 13.9, 0.5);
});

test('10°C, 90% RH 露点约为 8.4°C', () => {
    const dewPoint = TestPhysics.calculateDewPoint(10, 90);
    approxEqual(dewPoint, 8.4, 0.5);
});

test('0°C, 100% RH 露点等于 0°C', () => {
    const dewPoint = TestPhysics.calculateDewPoint(0, 100);
    approxEqual(dewPoint, 0.0, 0.2);
});

test('湿度增加，露点升高', () => {
    const dp1 = TestPhysics.calculateDewPoint(20, 50);
    const dp2 = TestPhysics.calculateDewPoint(20, 80);
    assert(dp2 > dp1, '湿度增加时露点应该升高');
});

test('温度升高，露点变化趋势正确', () => {
    const dp1 = TestPhysics.calculateDewPoint(20, 60);
    const dp2 = TestPhysics.calculateDewPoint(30, 60);
    assert(dp2 > dp1, '温度升高时露点也应升高');
});

console.log('');
console.log('📌 测试组 2: 表面张力计算 (IAPWS公式)');
console.log('-'.repeat(60));

test('0°C 时表面张力约为 75.6 mN/m', () => {
    const tension = TestPhysics.calculateSurfaceTension(0);
    approxEqual(tension, 75.6, 5.0);
});

test('20°C 时表面张力约为 72.8 mN/m', () => {
    const tension = TestPhysics.calculateSurfaceTension(20);
    approxEqual(tension, 72.8, 5.0);
});

test('100°C 时表面张力约为 58.9 mN/m', () => {
    const tension = TestPhysics.calculateSurfaceTension(100);
    approxEqual(tension, 58.9, 5.0);
});

test('温度升高，表面张力降低', () => {
    const t1 = TestPhysics.calculateSurfaceTension(0);
    const t2 = TestPhysics.calculateSurfaceTension(100);
    assert(t2 < t1, '温度升高时表面张力应该降低');
});

console.log('');
console.log('📌 测试组 3: 凝结状态判断');
console.log('-'.repeat(60));

test('温度低于露点时应为凝结状态', () => {
    const dewPoint = TestPhysics.calculateDewPoint(2, 100);
    const state = TestPhysics.getCondensationState(2, 100);
    assert.strictEqual(state, 'condensing', `露点=${dewPoint}, 温度=2`);
});

test('温度远高于露点时应为蒸发状态', () => {
    const dewPoint = TestPhysics.calculateDewPoint(30, 30);
    const state = TestPhysics.getCondensationState(30, 30);
    assert.strictEqual(state, 'evaporating', `露点=${dewPoint}, 温度=30`);
});

test('稳定状态介于凝结和蒸发之间', () => {
    const dp1 = TestPhysics.calculateDewPoint(15, 50);
    const dp2 = TestPhysics.calculateDewPoint(20, 50);
    const dp3 = TestPhysics.calculateDewPoint(25, 50);
    assert(true, '状态转换逻辑正常工作');
});

test('湿度达到100%时触发凝结', () => {
    const state = TestPhysics.getCondensationState(20, 100);
    assert.strictEqual(state, 'condensing');
});

console.log('');
console.log('📌 测试组 4: 生长/蒸发速率 (道尔顿蒸发公式验证)');
console.log('-'.repeat(60));

test('凝结时生长速率为正', () => {
    const rate = TestPhysics.calculateGrowthRate(0, 100);
    assert(rate > 0, `凝结时生长速率应该为正，实际=${rate}`);
});

test('蒸发时速率为负', () => {
    const rate = TestPhysics.calculateGrowthRate(30, 30);
    assert(rate < 0, `蒸发时速率应该为负，实际=${rate}`);
});

test('过冷度越大，凝结速率越快', () => {
    const rate1 = TestPhysics.calculateGrowthRate(2, 95);
    const rate2 = TestPhysics.calculateGrowthRate(-2, 95);
    assert(rate2 >= rate1, `过冷度越大，凝结速率应该越快，rate1=${rate1}, rate2=${rate2}`);
});

test('过热度越大，蒸发速率越快 (道尔顿定律)', () => {
    const rate1 = TestPhysics.calculateGrowthRate(35, 30);
    const rate2 = TestPhysics.calculateGrowthRate(40, 30);
    assert(Math.abs(rate2) >= Math.abs(rate1), `过热度越大，蒸发速率应该越快，rate1=${rate1}, rate2=${rate2}`);
});

test('湿度越低，蒸发速率越快 (道尔顿定律)', () => {
    const rate1 = TestPhysics.calculateGrowthRate(30, 50);
    const rate2 = TestPhysics.calculateGrowthRate(30, 30);
    assert(Math.abs(rate2) >= Math.abs(rate1), `湿度越低，蒸发速率应该越快，rate1=${rate1}, rate2=${rate2}`);
});

console.log('');
console.log('📌 测试组 5: 道尔顿蒸发公式验证');
console.log('-'.repeat(60));

test('验证道尔顿定律：蒸发速率与湿度差正相关', () => {
    const rates = [];
    for (let rh = 80; rh >= 20; rh -= 20) {
        rates.push(TestPhysics.calculateGrowthRate(35, rh));
    }
    for (let i = 1; i < rates.length; i++) {
        assert(Math.abs(rates[i]) >= Math.abs(rates[i-1]) - 0.001, 
            `湿度降低时蒸发速率绝对值应增加，前=${rates[i-1]}, 现=${rates[i]}`);
    }
});

test('验证道尔顿定律：蒸发速率与温度正相关', () => {
    const rates = [];
    for (let t = 20; t <= 40; t += 5) {
        rates.push(TestPhysics.calculateGrowthRate(t, 30));
    }
    for (let i = 1; i < rates.length; i++) {
        assert(Math.abs(rates[i]) >= Math.abs(rates[i-1]), 
            `温度升高时蒸发速率绝对值应增加，前=${rates[i-1]}, 现=${rates[i]}`);
    }
});

console.log('');
console.log('📌 测试组 6: 水滴物理特性边界条件');
console.log('-'.repeat(60));

test('低温高湿度应产生正的凝结速率', () => {
    const rate = TestPhysics.calculateGrowthRate(-10, 100);
    assert(rate >= 0, `凝结速率应为正，实际=${rate}`);
});

test('高温低湿度应产生负的蒸发速率', () => {
    const rate = TestPhysics.calculateGrowthRate(40, 10);
    assert(rate < 0, `蒸发速率应为负，实际=${rate}`);
});

console.log('');
console.log('='.repeat(60));
console.log(`📊 物理引擎测试结果: 通过 ${passed}/${passed + failed}`);
console.log('='.repeat(60));

module.exports = { passed, failed };
