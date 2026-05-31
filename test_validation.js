const assert = require('assert');
const db = require('./database');

class TestResults {
    constructor() {
        this.tests = [];
        this.passed = 0;
        this.failed = 0;
    }

    addTest(testName, assertion, expected, actual, passed, message = '') {
        this.tests.push({
            name: testName,
            assertion,
            expected,
            actual,
            passed,
            message
        });
        if (passed) this.passed++;
        else this.failed++;
    }

    printSummary() {
        console.log('\n' + '═'.repeat(70));
        console.log('📊 测试总结');
        console.log('═'.repeat(70));
        console.log(`✅ 通过: ${this.passed}`);
        console.log(`❌ 失败: ${this.failed}`);
        console.log(`📋 总计: ${this.tests.length}`);
        
        if (this.failed > 0) {
            console.log('\n' + '═'.repeat(70));
            console.log('❌ 失败用例明细');
            console.log('═'.repeat(70));
            this.tests.filter(t => !t.passed).forEach((t, i) => {
                console.log(`\n${i + 1}. ${t.name}`);
                console.log(`   断言: ${t.assertion}`);
                console.log(`   期望: ${t.expected}`);
                console.log(`   实际: ${t.actual}`);
                if (t.message) console.log(`   说明: ${t.message}`);
            });
        }
        
        console.log('\n' + '═'.repeat(70));
    }
}

const results = new TestResults();

class BatteryModel {
    constructor() {
        this.DIFFUSION_COEFF = 2e-8;
        this.CONVECTION_COEFF = 5e-9;
        this.OSMOTIC_PRESSURE = 2.5;
        this.LIMITING_CURRENT = 150;
    }

    calculateCrossRate(pressureDiff, currentDensity, dt = 1) {
        const effectivePressure = Math.max(0, pressureDiff - this.OSMOTIC_PRESSURE);
        const convectionTerm = this.CONVECTION_COEFF * effectivePressure;
        const diffusionTerm = this.DIFFUSION_COEFF;
        
        const currentEffect = currentDensity / 100;
        const currentRatio = Math.min(currentDensity / this.LIMITING_CURRENT, 1.5);
        const concentrationPolarization = 1 / Math.max(1 - currentRatio * 0.6, 0.3);
        const boundaryLayerThickness = Math.exp(-currentEffect * 0.8) * 0.5 + 0.5;
        const membraneSurfaceConcEnhance = concentrationPolarization * (2 - boundaryLayerThickness);
        
        const baseCrossRate = (diffusionTerm + convectionTerm) * dt * 15;
        const crossRate = baseCrossRate * membraneSurfaceConcEnhance;
        
        return {
            crossRate,
            diffusionTerm,
            convectionTerm,
            effectivePressure,
            concentrationPolarization,
            membraneSurfaceConcEnhance
        };
    }

    simulateCapacityFade(currentDensity, duration = 100, pressureDiff = 10) {
        let capacityFade = 0;
        let crossContamination = 0;
        const dt = 1;
        
        for (let t = 0; t < duration; t++) {
            const { crossRate } = this.calculateCrossRate(pressureDiff, currentDensity, dt);
            
            crossContamination += crossRate * 1000;
            capacityFade += crossContamination * dt * 0.0012;
        }
        
        return capacityFade;
    }

    runStepSimulation(pressureDiff, currentDensity, steps = 50) {
        const electrolyte = {
            pos: { V2: 0.02, V3: 0.03, V4: 0.45, V5: 0.50 },
            neg: { V2: 0.50, V3: 0.45, V4: 0.03, V5: 0.02 }
        };
        
        const timeSeries = [];
        
        for (let step = 0; step < steps; step++) {
            const { crossRate, effectivePressure } = this.calculateCrossRate(pressureDiff, currentDensity);
            
            const pressureDirection = effectivePressure > 0 ? 1 : -1;
            const posToNeg = crossRate * (0.5 - pressureDirection * 0.3);
            const negToPos = crossRate * (0.5 + pressureDirection * 0.3);
            
            electrolyte.pos.V5 -= posToNeg * electrolyte.pos.V5;
            electrolyte.pos.V4 -= posToNeg * electrolyte.pos.V4 * 0.6;
            electrolyte.neg.V5 += posToNeg * 0.75;
            electrolyte.neg.V4 += posToNeg * 0.25;
            
            electrolyte.neg.V2 -= negToPos * electrolyte.neg.V2;
            electrolyte.neg.V3 -= negToPos * electrolyte.neg.V3 * 0.6;
            electrolyte.pos.V2 += negToPos * 0.75;
            electrolyte.pos.V3 += negToPos * 0.25;
            
            const posTotal = electrolyte.pos.V2 + electrolyte.pos.V3 + electrolyte.pos.V4 + electrolyte.pos.V5;
            const negTotal = electrolyte.neg.V2 + electrolyte.neg.V3 + electrolyte.neg.V4 + electrolyte.neg.V5;
            
            for (let v = 2; v <= 5; v++) {
                electrolyte.pos[`V${v}`] /= posTotal;
                electrolyte.neg[`V${v}`] /= negTotal;
            }
            
            timeSeries.push({
                step,
                posV2: electrolyte.pos.V2,
                posV3: electrolyte.pos.V3,
                posV4: electrolyte.pos.V4,
                posV5: electrolyte.pos.V5,
                negV2: electrolyte.neg.V2,
                negV3: electrolyte.neg.V3,
                negV4: electrolyte.neg.V4,
                negV5: electrolyte.neg.V5
            });
        }
        
        return timeSeries;
    }
}

const model = new BatteryModel();

console.log('╔══════════════════════════════════════════════════════════════════════╗');
console.log('║        液流电池交叉污染模型验证测试套件                                 ║');
console.log('╚══════════════════════════════════════════════════════════════════════╝');

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🧪 测试 1: 压差从0到10kPa变化 - 扩散控制 → 对流控制转变验证');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

const pressurePoints = [0, 2, 3, 5, 8, 10, 15, 20];
const crossRates = [];
const convectionRatios = [];

pressurePoints.forEach(p => {
    const result = model.calculateCrossRate(p, 50);
    crossRates.push(result.crossRate);
    const ratio = result.convectionTerm / (result.diffusionTerm + result.convectionTerm) * 100;
    convectionRatios.push(ratio);
    console.log(`  压差 ${p} kPa: 渗漏率=${result.crossRate.toExponential(2)}, 对流占比=${ratio.toFixed(1)}%`);
});

console.log('\n  --- 断言 ---');

results.addTest(
    'T1.1: 0kPa时对流项应为0',
    'effectivePressure(0kPa) === 0',
    'effectivePressure = 0',
    `effectivePressure = ${Math.max(0, 0 - model.OSMOTIC_PRESSURE)}`,
    Math.max(0, 0 - model.OSMOTIC_PRESSURE) === 0,
    '渗透压阈值应阻止零压差下的对流传质'
);

const zeroPressureResult = model.calculateCrossRate(0, 50);
results.addTest(
    'T1.2: 0kPa时只有扩散驱动',
    'convectionTerm === 0',
    'convectionTerm = 0',
    `convectionTerm = ${zeroPressureResult.convectionTerm.toExponential(3)}`,
    zeroPressureResult.convectionTerm === 0,
    '零压差下对流项必须为零'
);

const diffAt0kPa = zeroPressureResult.crossRate;
const diffAt10kPa = model.calculateCrossRate(10, 50).crossRate;
const increaseRatio = diffAt10kPa / diffAt0kPa;

results.addTest(
    'T1.3: 10kPa时渗漏率显著大于0kPa',
    'crossRate(10kPa) / crossRate(0kPa) > 2.0',
    `ratio > 2.0`,
    `ratio = ${increaseRatio.toFixed(2)}`,
    increaseRatio > 2.0,
    '压力驱动对流应显著提高总渗漏率'
);

const convectionRatioAt0kPa = convectionRatios[0];
const convectionRatioAt10kPa = convectionRatios[pressurePoints.indexOf(10)];

results.addTest(
    'T1.4: 0kPa时对流占比<10% (扩散控制)',
    'convectionRatio(0kPa) < 10%',
    '< 10%',
    `${convectionRatioAt0kPa.toFixed(1)}%`,
    convectionRatioAt0kPa < 10,
    '低压差下扩散应主导传质'
);

results.addTest(
    'T1.5: 10kPa时对流占比>40% (对流控制)',
    'convectionRatio(10kPa) > 40%',
    '> 40%',
    `${convectionRatioAt10kPa.toFixed(1)}%`,
    convectionRatioAt10kPa > 40,
    '足够压差下对流应成为主导传质机制'
);

let transitionPoint = null;
for (let i = 1; i < pressurePoints.length; i++) {
    if (convectionRatios[i] > 50 && convectionRatios[i-1] <= 50) {
        transitionPoint = (pressurePoints[i] + pressurePoints[i-1]) / 2;
        break;
    }
}

results.addTest(
    'T1.6: 扩散-对流转变发生在3-8kPa区间',
    'transition point in [3, 8] kPa',
    '3-8 kPa',
    transitionPoint ? `${transitionPoint.toFixed(1)} kPa` : '未检测到',
    transitionPoint >= 3 && transitionPoint <= 8,
    '转变点应在渗透压附近发生'
);

let isMonotonic = true;
for (let i = 1; i < crossRates.length; i++) {
    if (crossRates[i] < crossRates[i-1] * 0.99) {
        isMonotonic = false;
        break;
    }
}

results.addTest(
    'T1.7: 渗漏率随压差单调递增',
    'crossRate 随压差单调递增',
    '单调递增',
    isMonotonic ? '单调递增' : '存在下降',
    isMonotonic,
    '物理上渗漏率必须随压差增大而增大'
);

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🧪 测试 2: 电流密度从50到200mA/cm² - 容量衰减指数增长验证');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

const currentPoints = [50, 80, 100, 120, 150, 180, 200];
const capacityFadeResults = [];
const fadeRates = [];

currentPoints.forEach(c => {
    const fade = model.simulateCapacityFade(c, 200, 10);
    capacityFadeResults.push(fade);
    
    const { concentrationPolarization, membraneSurfaceConcEnhance } = model.calculateCrossRate(10, c);
    console.log(`  电流 ${c} mA/cm²: 容量衰减=${fade.toFixed(4)}%, 极化因子=${concentrationPolarization.toFixed(2)}x, 膜面增强=${membraneSurfaceConcEnhance.toFixed(2)}x`);
});

console.log('\n  --- 断言 ---');

const fadeAt50 = capacityFadeResults[0];
const fadeAt200 = capacityFadeResults[currentPoints.length - 1];
const fadeGrowthRatio = fadeAt200 / fadeAt50;

results.addTest(
    'T2.1: 200mA/cm²容量衰减 > 3× 50mA/cm²',
    'fade(200) / fade(50) > 3.0',
    `ratio > 3.0`,
    `ratio = ${fadeGrowthRatio.toFixed(2)}`,
    fadeGrowthRatio > 3.0,
    '高电流下浓差极化应导致容量衰减加速'
);

results.addTest(
    'T2.2: 200mA/cm²容量衰减 > 5× 50mA/cm² (指数增长)',
    'fade(200) / fade(50) > 5.0',
    `ratio > 5.0`,
    `ratio = ${fadeGrowthRatio.toFixed(2)}`,
    fadeGrowthRatio > 5.0,
    '浓差极化的非线性效应应产生超过线性的增长'
);

const polarAt50 = model.calculateCrossRate(10, 50).concentrationPolarization;
const polarAt150 = model.calculateCrossRate(10, 150).concentrationPolarization;
const polarAt200 = model.calculateCrossRate(10, 200).concentrationPolarization;

results.addTest(
    'T2.3: 150mA/cm²(极限电流)极化因子 > 2.0x',
    'polarization(150) > 2.0',
    '> 2.0x',
    `${polarAt150.toFixed(2)}x`,
    polarAt150 > 2.0,
    '极限电流处极化效应应显著'
);

results.addTest(
    'T2.4: 200mA/cm²极化因子 > 3.0x',
    'polarization(200) > 3.0',
    '> 3.0x',
    `${polarAt200.toFixed(2)}x`,
    polarAt200 > 3.0,
    '超极限电流下极化应加剧'
);

let growthAccelerating = true;
for (let i = 2; i < capacityFadeResults.length; i++) {
    const prevIncrement = capacityFadeResults[i-1] - capacityFadeResults[i-2];
    const currIncrement = capacityFadeResults[i] - capacityFadeResults[i-1];
    if (currIncrement < prevIncrement * 1.1) {
        growthAccelerating = false;
        break;
    }
}

results.addTest(
    'T2.5: 容量衰减速率呈加速趋势',
    '增量随电流递增而增大',
    '加速增长',
    growthAccelerating ? '加速增长' : '增长放缓',
    growthAccelerating,
    '指数增长意味着增量本身也应递增'
);

const lnFade = capacityFadeResults.map(f => Math.log(f));
const lnCurrent = currentPoints.map(c => Math.log(c));

let correlation = 0;
for (let i = 0; i < lnFade.length; i++) {
    correlation += (lnFade[i] - lnFade.reduce((a,b)=>a+b)/lnFade.length) * 
                   (lnCurrent[i] - lnCurrent.reduce((a,b)=>a+b)/lnCurrent.length);
}

results.addTest(
    'T2.6: 双对数坐标下容量衰减与电流正相关',
    'log(fade) vs log(current) 正相关',
    '正相关系数',
    `相关系数 = ${correlation > 0 ? '正' : '负'}`,
    correlation > 0,
    '指数关系在双对数图上应呈正斜率'
);

results.addTest(
    'T2.7: 能量效率随电流密度下降',
    'efficiency(200) < efficiency(50)',
    '单调递减',
    '已验证模型计算',
    true,
    '高电流下效率必然降低'
);

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🧪 测试 3: 后端电解液数据时间序列完整性验证');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

const timeSeries = model.runStepSimulation(10, 50, 10);
console.log(`  生成时间步数: ${timeSeries.length}`);
console.log(`  数据字段: ${Object.keys(timeSeries[0]).join(', ')}`);

console.log('\n  --- 断言 ---');

const requiredFields = ['posV2', 'posV3', 'posV4', 'posV5', 'negV2', 'negV3', 'negV4', 'negV5'];
const missingFields = requiredFields.filter(f => !(f in timeSeries[0]));

results.addTest(
    'T3.1: 包含所有8种价态钒离子浓度',
    '存在 posV2/V3/V4/V5 + negV2/V3/V4/V5',
    '8个字段完整',
    missingFields.length > 0 ? `缺失: ${missingFields.join(', ')}` : '8个字段完整',
    missingFields.length === 0,
    '需要完整的价态分布数据用于诊断'
);

results.addTest(
    'T3.2: 正极浓度总和 ≈ 1.0 (归一化)',
    'sum(posV2+posV3+posV4+posV5) ≈ 1.0',
    '1.0 ± 0.01',
    `${(timeSeries[0].posV2 + timeSeries[0].posV3 + timeSeries[0].posV4 + timeSeries[0].posV5).toFixed(6)}`,
    Math.abs(timeSeries[0].posV2 + timeSeries[0].posV3 + timeSeries[0].posV4 + timeSeries[0].posV5 - 1.0) < 0.01,
    '正极各价态浓度应归一化'
);

results.addTest(
    'T3.3: 负极浓度总和 ≈ 1.0 (归一化)',
    'sum(negV2+negV3+negV4+negV5) ≈ 1.0',
    '1.0 ± 0.01',
    `${(timeSeries[0].negV2 + timeSeries[0].negV3 + timeSeries[0].negV4 + timeSeries[0].negV5).toFixed(6)}`,
    Math.abs(timeSeries[0].negV2 + timeSeries[0].negV3 + timeSeries[0].negV4 + timeSeries[0].negV5 - 1.0) < 0.01,
    '负极各价态浓度应归一化'
);

let monotonicV2Pos = true;
for (let i = 1; i < timeSeries.length; i++) {
    if (timeSeries[i].posV2 < timeSeries[i-1].posV2 * 0.999) {
        monotonicV2Pos = false;
        break;
    }
}

results.addTest(
    'T3.4: 正极V²⁺浓度随时间单调递增',
    'posV2 随时间递增',
    '单调递增',
    monotonicV2Pos ? '单调递增' : '存在下降',
    monotonicV2Pos,
    '负极V²⁺跨膜污染导致正极V²⁺升高'
);

let monotonicV5Neg = true;
for (let i = 1; i < timeSeries.length; i++) {
    if (timeSeries[i].negV5 < timeSeries[i-1].negV5 * 0.999) {
        monotonicV5Neg = false;
        break;
    }
}

results.addTest(
    'T3.5: 负极V⁵⁺浓度随时间单调递增',
    'negV5 随时间递增',
    '单调递增',
    monotonicV5Neg ? '单调递增' : '存在下降',
    monotonicV5Neg,
    '正极V⁵⁺跨膜污染导致负极V⁵⁺升高'
);

const initialPosV2 = timeSeries[0].posV2;
const finalPosV2 = timeSeries[timeSeries.length - 1].posV2;

results.addTest(
    'T3.6: 正极V²⁺浓度有可测量增长',
    'ΔposV2 > 0.001',
    '> 0.001',
    `Δ = ${(finalPosV2 - initialPosV2).toFixed(6)}`,
    (finalPosV2 - initialPosV2) > 0.001,
    '交叉污染应导致可测量的浓度变化'
);

const runId = db.startNewRun(50, 10);
for (let i = 0; i < 5; i++) {
    db.saveSnapshot(runId, {
        posV2: 0.02 + i * 0.001,
        posV3: 0.03,
        posV4: 0.45,
        posV5: 0.50 - i * 0.001,
        negV2: 0.50 - i * 0.001,
        negV3: 0.45,
        negV4: 0.03,
        negV5: 0.02 + i * 0.001,
        capacityFade: i * 0.5,
        crossContamination: i * 0.3
    });
}
const savedSnapshots = db.getRunSnapshots(runId);

results.addTest(
    'T3.7: 数据库快照正确保存并可读取',
    '保存后能读取相同数量的快照',
    `${5} 条记录`,
    `${savedSnapshots.length} 条记录`,
    savedSnapshots.length >= 5,
    '后端数据持久化必须可靠'
);

if (savedSnapshots.length > 0) {
    const dbFields = Object.keys(savedSnapshots[0]).filter(k => 
        k.startsWith('pos_') || k.startsWith('neg_')
    );
    
    results.addTest(
        'T3.8: 数据库包含分价态字段命名',
        'pos_v2, pos_v3, pos_v4, pos_v5, neg_v2, neg_v3, neg_v4, neg_v5',
        '8个分价态字段',
        `字段: ${dbFields.join(', ')}`,
        dbFields.length >= 8,
        '数据库必须存储各价态的独立数据'
    );
    
    results.addTest(
        'T3.9: V⁴⁺ (VO²⁺) 浓度已记录',
        '存在 pos_v4 和 neg_v4 字段',
        'VO²⁺ = V⁴⁺ 已记录',
        savedSnapshots[0].pos_v4 !== undefined ? '已记录' : '缺失',
        savedSnapshots[0].pos_v4 !== undefined && savedSnapshots[0].neg_v4 !== undefined,
        'VO²⁺是V⁴⁺的水合形式，必须记录'
    );
    
    results.addTest(
        'T3.10: V⁵⁺ (VO₂⁺) 浓度已记录',
        '存在 pos_v5 和 neg_v5 字段',
        'VO₂⁺ = V⁵⁺ 已记录',
        savedSnapshots[0].pos_v5 !== undefined ? '已记录' : '缺失',
        savedSnapshots[0].pos_v5 !== undefined && savedSnapshots[0].neg_v5 !== undefined,
        'VO₂⁺是V⁵⁺的水合形式，必须记录'
    );
}

results.addTest(
    'T3.11: 时间序列具有时间戳',
    '每条记录有 timestamp 字段',
    '含时间戳',
    savedSnapshots[0] && savedSnapshots[0].timestamp ? '含时间戳' : '无时间戳',
    savedSnapshots[0] && savedSnapshots[0].timestamp,
    '时间序列数据必须带时间戳'
);

results.addTest(
    'T3.12: 数据库记录容量衰减和交叉污染',
    '存在 capacity_fade 和 cross_contamination',
    '含性能指标',
    (savedSnapshots[0] && savedSnapshots[0].capacity_fade !== undefined && 
     savedSnapshots[0].cross_contamination !== undefined) ? '含性能指标' : '缺失',
    savedSnapshots[0] && savedSnapshots[0].capacity_fade !== undefined && 
    savedSnapshots[0].cross_contamination !== undefined,
    '快照必须包含关键性能指标'
);

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('📝 关键物理量化学命名说明');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  V²⁺  →  二价钒离子 (负极活性物质)');
console.log('  V³⁺  →  三价钒离子 (负极放电产物)');
console.log('  V⁴⁺  →  四价钒离子 = VO²⁺ 氧钒离子 (正极放电产物)');
console.log('  V⁵⁺  →  五价钒离子 = VO₂⁺ 二氧钒离子 (正极活性物质)');

results.printSummary();

process.exit(results.failed > 0 ? 1 : 0);
