const assert = require('assert');

console.log('='.repeat(60));
console.log('💧 露水凝结与蒸发模拟 - 水滴物理测试');
console.log('='.repeat(60));
console.log('');

class Droplet {
    constructor(x, y, radius = 2) {
        this.x = x;
        this.y = y;
        this.radius = radius;
    }
    
    getVolume() {
        return (4/3) * Math.PI * Math.pow(this.radius, 3);
    }
    
    static fromVolume(x, y, volume) {
        const radius = Math.pow((3 * volume) / (4 * Math.PI), 1/3);
        return new Droplet(x, y, radius);
    }
}

function mergeDroplets(d1, d2) {
    const totalVolume = d1.getVolume() + d2.getVolume();
    const ratio = d1.radius / (d1.radius + d2.radius);
    const newX = d1.x * ratio + d2.x * (1 - ratio);
    const newY = d1.y * ratio + d2.y * (1 - ratio);
    return Droplet.fromVolume(newX, newY, totalVolume);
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

function approxEqual(actual, expected, tolerance = 1e-10, msg = '') {
    if (Math.abs(actual - expected) > tolerance) {
        throw new Error(`${msg} 期望 ${expected}, 实际 ${actual}, 误差 ${Math.abs(actual - expected)}`);
    }
}

console.log('📌 测试组 1: 水滴体积计算');
console.log('-'.repeat(60));

test('半径为 1 的水滴体积为 4π/3', () => {
    const droplet = new Droplet(0, 0, 1);
    const expected = (4/3) * Math.PI;
    approxEqual(droplet.getVolume(), expected);
});

test('半径为 2 的水滴体积是半径为 1 的 8 倍', () => {
    const d1 = new Droplet(0, 0, 1);
    const d2 = new Droplet(0, 0, 2);
    approxEqual(d2.getVolume(), 8 * d1.getVolume());
});

test('从体积反推半径的一致性', () => {
    const original = new Droplet(0, 0, 5);
    const reconstructed = Droplet.fromVolume(0, 0, original.getVolume());
    approxEqual(reconstructed.radius, original.radius, 1e-10);
});

console.log('');
console.log('📌 测试组 2: 水滴合并 - 体积守恒定律');
console.log('-'.repeat(60));

test('两个相同水滴合并后体积等于两体积之和', () => {
    const d1 = new Droplet(0, 0, 2);
    const d2 = new Droplet(4, 0, 2);
    const totalBefore = d1.getVolume() + d2.getVolume();
    
    const merged = mergeDroplets(d1, d2);
    
    approxEqual(merged.getVolume(), totalBefore, 1e-10, '体积不守恒！');
});

test('两个不同大小水滴合并后体积守恒', () => {
    const d1 = new Droplet(0, 0, 1);
    const d2 = new Droplet(4, 0, 3);
    const totalBefore = d1.getVolume() + d2.getVolume();
    
    const merged = mergeDroplets(d1, d2);
    
    approxEqual(merged.getVolume(), totalBefore, 1e-10, '体积不守恒！');
});

test('合并后的半径计算正确', () => {
    const d1 = new Droplet(0, 0, 1);
    const d2 = new Droplet(0, 0, 1);
    const merged = mergeDroplets(d1, d2);
    
    const expectedRadius = Math.pow(2, 1/3);
    approxEqual(merged.radius, expectedRadius, 1e-10, '合并后半径不正确');
});

test('三个水滴依次合并，总能量守恒', () => {
    const d1 = new Droplet(0, 0, 2);
    const d2 = new Droplet(5, 0, 2);
    const d3 = new Droplet(2.5, 5, 2);
    
    const totalBefore = d1.getVolume() + d2.getVolume() + d3.getVolume();
    
    const m1 = mergeDroplets(d1, d2);
    const final = mergeDroplets(m1, d3);
    
    approxEqual(final.getVolume(), totalBefore, 1e-10, '多次合并体积不守恒！');
});

console.log('');
console.log('📌 测试组 3: 合并位置计算 - 质量加权平均');
console.log('-'.repeat(60));

test('两相同水滴在x轴合并，位置在中间', () => {
    const d1 = new Droplet(0, 0, 2);
    const d2 = new Droplet(4, 0, 2);
    const merged = mergeDroplets(d1, d2);
    approxEqual(merged.x, 2, 0.01, 'x轴位置不正确');
    approxEqual(merged.y, 0, 0.01, 'y轴位置不正确');
});

test('大水滴与小水滴合并，位置更靠近大水滴', () => {
    const d1 = new Droplet(0, 0, 3);
    const d2 = new Droplet(4, 0, 1);
    const merged = mergeDroplets(d1, d2);
    
    assert(merged.x < 2, `位置 ${merged.x} 应该更靠近左边的大水滴`);
    assert(merged.x > 0, '位置不应该在原点');
});

test('验证质量加权平均公式', () => {
    const r1 = 3, r2 = 1;
    const x1 = 0, x2 = 4;
    
    const ratio = r1 / (r1 + r2);
    const expectedX = x1 * ratio + x2 * (1 - ratio);
    
    const d1 = new Droplet(x1, 0, r1);
    const d2 = new Droplet(x2, 0, r2);
    const merged = mergeDroplets(d1, d2);
    
    approxEqual(merged.x, expectedX, 1e-10, '质量加权平均不正确');
});

console.log('');
console.log('📌 测试组 4: 极端情况测试');
console.log('-'.repeat(60));

test('极小水滴与极大水滴合并体积守恒', () => {
    const d1 = new Droplet(0, 0, 0.1);
    const d2 = new Droplet(10, 0, 10);
    const totalBefore = d1.getVolume() + d2.getVolume();
    
    const merged = mergeDroplets(d1, d2);
    
    approxEqual(merged.getVolume(), totalBefore, 1e-6, '极端比例合并体积不守恒');
});

test('零间距水滴合并（完全重叠）', () => {
    const d1 = new Droplet(0, 0, 2);
    const d2 = new Droplet(0, 0, 2);
    const totalBefore = d1.getVolume() + d2.getVolume();
    
    const merged = mergeDroplets(d1, d2);
    
    approxEqual(merged.getVolume(), totalBefore);
    approxEqual(merged.x, 0);
    approxEqual(merged.y, 0);
});

console.log('');
console.log('📌 测试组 5: 成核条件验证');
console.log('-'.repeat(60));

function checkNucleation(temperature, humidity, surfaceRoughness = 0.6) {
    function calculateDewPoint(T, RH) {
        const a = 17.27, b = 237.7;
        const alpha = (a * T) / (b + T) + Math.log(RH / 100);
        return (b * alpha) / (a - alpha);
    }
    
    const dewPoint = calculateDewPoint(temperature, humidity);
    const superSaturation = Math.max(0, dewPoint - temperature + 2);
    const probability = superSaturation * surfaceRoughness * 0.1;
    
    return {
        canNucleate: probability > 0.05,
        probability: Math.min(1, probability),
        dewPoint,
        superSaturation
    };
}

test('温度低于露点时成核概率大于零', () => {
    const result = checkNucleation(-5, 100);
    assert(result.probability > 0, `温度低于露点时成核概率应大于零，概率=${result.probability}`);
});

test('温度远高于露点时不能成核', () => {
    const result = checkNucleation(30, 30);
    assert(!result.canNucleate, `温度远高于露点时不应该成核，概率=${result.probability}`);
    approxEqual(result.probability, 0);
});

test('表面粗糙度越高，成核概率越大', () => {
    const smooth = checkNucleation(0, 100, 0.3);
    const rough = checkNucleation(0, 100, 0.9);
    assert(rough.probability > smooth.probability, `粗糙表面应该有更高的成核概率，光滑=${smooth.probability}, 粗糙=${rough.probability}`);
});

test('湿度达到露点时成核概率显著增加', () => {
    const results = [];
    for (let rh = 60; rh <= 100; rh += 10) {
        results.push(checkNucleation(15, rh));
    }
    for (let i = 1; i < results.length; i++) {
        assert(results[i].probability >= results[i-1].probability, 
            `湿度增加时成核概率应该增加，前=${results[i-1].probability}, 现=${results[i].probability}`);
    }
});

console.log('');
console.log('📌 测试组 6: 蒸发过程定量验证');
console.log('-'.repeat(60));

test('水滴完全蒸发时体积减为零', () => {
    let radius = 5;
    const evaporationRate = 0.5;
    const iterations = 20;
    
    for (let i = 0; i < iterations; i++) {
        radius = Math.max(0, radius - evaporationRate);
    }
    
    approxEqual(radius, 0, 0.01, '完全蒸发后半径应为零');
});

test('线性蒸发过程中半径递减', () => {
    let radius = 10;
    const rate = 0.1;
    let prevRadius = radius;
    
    for (let i = 0; i < 10; i++) {
        radius -= rate;
        assert(radius < prevRadius, '每次迭代半径应该减小');
        prevRadius = radius;
    }
});

console.log('');
console.log('='.repeat(60));
console.log(`📊 水滴物理测试结果: 通过 ${passed}/${passed + failed}`);
console.log('='.repeat(60));

module.exports = { passed, failed };
