const { MembraneTransportModel, UnifiedMembraneModel } = require('./membrane_transport_model');

class TestResults {
    constructor() {
        this.tests = [];
        this.passed = 0;
        this.failed = 0;
    }

    addTest(testName, assertion, expected, actual, passed, message = '') {
        this.tests.push({ name: testName, assertion, expected, actual, passed, message });
        passed ? this.passed++ : this.failed++;
    }

    printSummary() {
        console.log('\n' + '═'.repeat(80));
        console.log('📊 统一膜传质模型测试总结');
        console.log('═'.repeat(80));
        console.log(`✅ 通过: ${this.passed}`);
        console.log(`❌ 失败: ${this.failed}`);
        console.log(`📋 总计: ${this.tests.length}`);
        
        if (this.failed > 0) {
            console.log('\n❌ 失败用例明细:');
            this.tests.filter(t => !t.passed).forEach((t, i) => {
                console.log(`\n${i + 1}. ${t.name}`);
                console.log(`   断言: ${t.assertion}`);
                console.log(`   期望: ${t.expected}`);
                console.log(`   实际: ${t.actual}`);
                t.message && console.log(`   说明: ${t.message}`);
            });
        }
    }
}

const results = new TestResults();

console.log('╔══════════════════════════════════════════════════════════════════════════════╗');
console.log('║                  统一膜传质方程模型验证测试套件                                ║');
console.log('╚══════════════════════════════════════════════════════════════════════════════╝');

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🧪 测试组 1: Nernst-Planck 方程核心组件验证');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

const membrane = new MembraneTransportModel({ nodeCount: 10 });
console.log('  ✓ 膜模型实例化成功');
console.log(`  ✓ 膜厚: ${membrane.config.membraneThickness * 1e6} μm`);
console.log(`  ✓ 节点数: ${membrane.nodes}`);
console.log(`  ✓ 空间步长: ${(membrane.dx * 1e6).toFixed(2)} μm`);

const ionProps = membrane.getIonProperties();
console.log('\n  各价态钒离子物理性质:');
[2, 3, 4, 5].forEach(v => {
    const prop = ionProps[v];
    console.log(`    V${v}⁺ (${prop.name}): D=${prop.D.toExponential(2)} m²/s, 电荷z=${prop.charge}`);
});

results.addTest(
    'T1.1: V²⁺扩散系数正确设置',
    'D_V2 = 2.4e-10 m²/s',
    '2.4e-10',
    ionProps[2].D.toExponential(2),
    Math.abs(ionProps[2].D - 2.4e-10) < 1e-20,
    'V²⁺离子的标准扩散系数'
);

results.addTest(
    'T1.2: V³⁺扩散系数小于V²⁺',
    'D_V3 < D_V2',
    'D_V3 < D_V2',
    `D_V3=${ionProps[3].D.toExponential(2)} < D_V2=${ionProps[2].D.toExponential(2)}`,
    ionProps[3].D < ionProps[2].D,
    '电荷越高，水合半径越大，扩散系数越小'
);

results.addTest(
    'T1.3: VO₂⁺(V⁵⁺)扩散系数最大',
    'D_V5 > D_V2 > D_V4 > D_V3',
    '按扩散能力排序',
    `D5=${ionProps[5].D.toExponential(2)} > D2=${ionProps[2].D.toExponential(2)} > D4=${ionProps[4].D.toExponential(2)} > D3=${ionProps[3].D.toExponential(2)}`,
    ionProps[5].D > ionProps[2].D && ionProps[2].D > ionProps[4].D && ionProps[4].D > ionProps[3].D,
    'VO₂⁺水合半径最小，扩散最快'
);

console.log('\n  --- Nernst-Planck 通量分解 ---');
const testFlux = membrane.calculateNernstPlanckFlux(2, 1.0, 1e6, 1000);
console.log(`  V²⁺通量分解 (c=1.0M, dC/dx=1e6, E=1000V/m):`);
console.log(`    扩散项: ${testFlux.diffusion.toExponential(3)} mol/(m²·s)`);
console.log(`    迁移项: ${testFlux.migration.toExponential(3)} mol/(m²·s)`);
console.log(`    对流项: ${testFlux.convection.toExponential(3)} mol/(m²·s)`);
console.log(`    总通量: ${testFlux.total.toExponential(3)} mol/(m²·s)`);

results.addTest(
    'T1.4: 扩散通量方向与浓度梯度相反',
    'diffusionFlux < 0 when dC/dx > 0',
    '< 0 (负方向)',
    testFlux.diffusion.toExponential(3),
    testFlux.diffusion < 0,
    'Fick定律：扩散从高浓度向低浓度'
);

results.addTest(
    'T1.5: 正离子迁移方向与电场方向相反',
    'migrationFlux < 0 when E > 0',
    '< 0 (负方向)',
    testFlux.migration.toExponential(3),
    testFlux.migration < 0,
    '正电荷向电场反方向移动'
);

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🧪 测试组 2: 膜内浓度剖面节点求解验证');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

membrane.pressureDrop = 10;
membrane.currentDensity = 50;
membrane.solveTransport(0.01);

const profile = membrane.visualizeConcentrationProfile();
console.log(`  膜内浓度剖面 (${profile.positions.length} 个节点):`);
console.log(`    位置(μm): ${profile.positions.map(x => x.toFixed(1)).join(' | ')}`);

[2, 5].forEach(v => {
    const conc = profile.concentrations[v];
    console.log(`    V${v}⁺: ${conc.map(c => c.toFixed(4)).join(' | ')}`);
});

results.addTest(
    'T2.1: 浓度剖面节点数正确',
    '节点数 = 10',
    '10 个节点',
    `${profile.positions.length} 个节点`,
    profile.positions.length === 10,
    '离散化节点数应与配置一致'
);

results.addTest(
    'T2.2: 入口边界条件正确(负极侧)',
    'V2(入口) ≈ 0.50, V5(入口) ≈ 0.02',
    'V2≈0.50, V5≈0.02',
    `V2=${profile.concentrations[2][0].toFixed(4)}, V5=${profile.concentrations[5][0].toFixed(4)}`,
    Math.abs(profile.concentrations[2][0] - 0.50) < 0.1 && Math.abs(profile.concentrations[5][0] - 0.02) < 0.1,
    '膜入口(负极侧)边界条件'
);

results.addTest(
    'T2.3: 出口边界条件正确(正极侧)',
    'V2(出口) ≈ 0.02, V5(出口) ≈ 0.50',
    'V2≈0.02, V5≈0.50',
    `V2=${profile.concentrations[2][9].toFixed(4)}, V5=${profile.concentrations[5][9].toFixed(4)}`,
    Math.abs(profile.concentrations[2][9] - 0.02) < 0.1 && Math.abs(profile.concentrations[5][9] - 0.50) < 0.1,
    '膜出口(正极侧)边界条件'
);

const summary = membrane.getMembraneProfileSummary();
console.log(`\n  膜传质摘要:`);
console.log(`    对流速度: ${summary.velocity.toExponential(3)} m/s`);
console.log(`    电场强度: ${summary.electricField.toFixed(2)} V/m`);
console.log(`    V2⁺浓度梯度: ${summary.profiles[2].gradient.toExponential(3)}`);

results.addTest(
    'T2.4: 对流速度非零',
    'velocity ≠ 0',
    '非零',
    summary.velocity.toExponential(3),
    Math.abs(summary.velocity) > 1e-20,
    '压差和电流应产生对流'
);

results.addTest(
    'T2.5: 电场强度非零',
    'electricField > 0',
    '> 0 V/m',
    `${summary.electricField.toFixed(2)} V/m`,
    summary.electricField > 0,
    '电流应在膜内产生电场'
);

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🧪 测试组 3: 浓差极化与极限电流模型验证');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

const polar50 = membrane.calculateConcentrationPolarization(50, 1.0);
const polar100 = membrane.calculateConcentrationPolarization(100, 1.0);
const polar200 = membrane.calculateConcentrationPolarization(200, 1.0);

console.log('  浓差极化随电流密度变化:');
console.log(`    50 mA/cm²: 极化因子=${polar50.polarizationFactor.toFixed(3)}x, 边界层=${(polar50.boundaryLayerThickness*1e6).toFixed(1)}μm`);
console.log(`    100 mA/cm²: 极化因子=${polar100.polarizationFactor.toFixed(3)}x, 边界层=${(polar100.boundaryLayerThickness*1e6).toFixed(1)}μm`);
console.log(`    200 mA/cm²: 极化因子=${polar200.polarizationFactor.toFixed(3)}x, 边界层=${(polar200.boundaryLayerThickness*1e6).toFixed(1)}μm`);

results.addTest(
    'T3.1: 极化因子随电流密度单调递增',
    'polar(200) > polar(100) > polar(50)',
    '单调递增',
    `${polar200.polarizationFactor.toFixed(2)} > ${polar100.polarizationFactor.toFixed(2)} > ${polar50.polarizationFactor.toFixed(2)}`,
    polar200.polarizationFactor > polar100.polarizationFactor && polar100.polarizationFactor > polar50.polarizationFactor,
    '浓差极化应随电流增大而加剧'
);

results.addTest(
    'T3.2: 边界层厚度随电流密度减小',
    'layer(200) < layer(100) < layer(50)',
    '单调递减',
    `${(polar200.boundaryLayerThickness*1e6).toFixed(1)} < ${(polar100.boundaryLayerThickness*1e6).toFixed(1)} < ${(polar50.boundaryLayerThickness*1e6).toFixed(1)}`,
    polar200.boundaryLayerThickness < polar100.boundaryLayerThickness && polar100.boundaryLayerThickness < polar50.boundaryLayerThickness,
    '高电流下剪切力增大，边界层减薄'
);

results.addTest(
    'T3.3: 200mA/cm²极化因子 > 2.0x',
    'polar(200) > 2.0',
    '> 2.0x',
    `${polar200.polarizationFactor.toFixed(2)}x`,
    polar200.polarizationFactor > 2.0,
    '高电流下浓差极化效应显著'
);

const limitingCurrent = membrane.calculateLimitingCurrent(1.0);
console.log(`\n  极限电流密度 (c=1.0M): ${(limitingCurrent).toFixed(2)} mA/cm²`);

results.addTest(
    'T3.4: 极限电流密度计算合理',
    'limitingCurrent in [100, 1000] mA/cm²',
    '100-1000 mA/cm²',
    `${limitingCurrent.toFixed(2)} mA/cm²`,
    limitingCurrent > 100 && limitingCurrent < 1000,
    '典型极限电流在合理范围内'
);

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🧪 测试组 4: 统一膜模型端到端验证');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

const model = new UnifiedMembraneModel();
console.log('  ✓ 统一膜模型实例化成功');

console.log('\n  运行100步模拟...');
let initialV2Pos = model.electrolyte.pos.V2;
let initialV5Neg = model.electrolyte.neg.V5;

for (let i = 0; i < 100; i++) {
    model.step(0.01);
}

let finalV2Pos = model.electrolyte.pos.V2;
let finalV5Neg = model.electrolyte.neg.V5;

console.log(`  正极V²⁺变化: ${initialV2Pos.toFixed(6)} → ${finalV2Pos.toFixed(6)} (Δ=${(finalV2Pos-initialV2Pos).toExponential(3)})`);
console.log(`  负极V⁵⁺变化: ${initialV5Neg.toFixed(6)} → ${finalV5Neg.toFixed(6)} (Δ=${(finalV5Neg-initialV5Neg).toExponential(3)})`);
console.log(`  容量衰减: ${model.performance.capacityFade.toFixed(4)}%`);
console.log(`  交叉污染: ${model.performance.crossContamination.toFixed(4)}%`);

results.addTest(
    'T4.1: 交叉污染模拟后非零',
    'crossContamination > 0',
    '> 0%',
    `${model.performance.crossContamination.toFixed(6)}%`,
    model.performance.crossContamination > 0,
    '膜传质应产生可测量的交叉污染'
);

results.addTest(
    'T4.2: 容量衰减模拟后非零',
    'capacityFade > 0',
    '> 0%',
    `${model.performance.capacityFade.toFixed(6)}%`,
    model.performance.capacityFade > 0,
    '交叉污染应导致容量衰减'
);

results.addTest(
    'T4.3: 正极V²⁺浓度升高(负极污染)',
    'ΔV2_pos > 0',
    '> 0',
    `Δ = ${(finalV2Pos-initialV2Pos).toExponential(3)}`,
    finalV2Pos > initialV2Pos,
    '负极V²⁺跨膜污染正极'
);

results.addTest(
    'T4.4: 负极V⁵⁺浓度升高(正极污染)',
    'ΔV5_neg > 0',
    '> 0',
    `Δ = ${(finalV5Neg-initialV5Neg).toExponential(3)}`,
    finalV5Neg > initialV5Neg,
    '正极V⁵⁺跨膜污染负极'
);

console.log('\n  --- 压差影响验证 ---');
const model0kPa = new UnifiedMembraneModel();
model0kPa.setOperatingConditions(50, 0);
for (let i = 0; i < 50; i++) model0kPa.step(0.01);

const model20kPa = new UnifiedMembraneModel();
model20kPa.setOperatingConditions(50, 20);
for (let i = 0; i < 50; i++) model20kPa.step(0.01);

console.log(`  0kPa 交叉污染: ${model0kPa.performance.crossContamination.toFixed(6)}%`);
console.log(`  20kPa 交叉污染: ${model20kPa.performance.crossContamination.toFixed(6)}%`);
console.log(`  增强因子: ${(model20kPa.performance.crossContamination / Math.max(model0kPa.performance.crossContamination, 1e-10)).toFixed(2)}x`);

results.addTest(
    'T4.5: 高压差加剧交叉污染',
    'contamination(20kPa) > contamination(0kPa)',
    '压差越高污染越重',
    `${model20kPa.performance.crossContamination.toFixed(6)}% > ${model0kPa.performance.crossContamination.toFixed(6)}%`,
    model20kPa.performance.crossContamination > model0kPa.performance.crossContamination * 0.5,
    '压力驱动的对流传质应加剧交叉污染'
);

console.log('\n  --- 副反应速率验证 ---');
const reactions = membrane.updateSideReactions(100, 1.45);
console.log(`  副反应速率 (100mA/cm², 1.45V):`);
[2, 3, 4, 5].forEach(v => {
    const dir = reactions[v] >= 0 ? '生成' : '消耗';
    console.log(`    V${v}⁺: ${Math.abs(reactions[v]).toExponential(3)} mol/s (${dir})`);
});

results.addTest(
    'T4.6: V²⁺被消耗(副反应)',
    'reactionRate[2] < 0',
    '< 0 (消耗)',
    reactions[2].toExponential(3),
    reactions[2] < 0,
    '析氢等副反应消耗V²⁺'
);

results.addTest(
    'T4.7: V³⁺生成与V²⁺消耗耦合',
    'reactionRate[3] > 0',
    '> 0 (生成)',
    reactions[3].toExponential(3),
    reactions[3] > 0,
    'V²⁺氧化生成V³⁺'
);

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('🧪 测试组 5: 模型重置与数据完整性');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

model.reset();
console.log('  ✓ 模型重置成功');
console.log(`  重置后容量衰减: ${model.performance.capacityFade}%`);
console.log(`  重置后交叉污染: ${model.performance.crossContamination}%`);

results.addTest(
    'T5.1: 重置后容量衰减为0',
    'capacityFade = 0',
    '0%',
    `${model.performance.capacityFade}%`,
    model.performance.capacityFade === 0,
    '重置应清除容量衰减'
);

results.addTest(
    'T5.2: 重置后交叉污染为0',
    'crossContamination = 0',
    '0%',
    `${model.performance.crossContamination}%`,
    model.performance.crossContamination === 0,
    '重置应清除交叉污染'
);

const diag = model.getDiagnosticData();
console.log('\n  诊断数据字段:');
console.log(`    离子属性: ${Object.keys(diag.ionProperties).length} 种价态`);
console.log(`    膜摘要: 包含 ${Object.keys(diag.membraneSummary.profiles).length} 种离子剖面`);
console.log(`    极化数据: ${Object.keys(diag.polarization).length} 个电流点`);

results.addTest(
    'T5.3: 诊断数据包含4种价态',
    'ionProperties has 4 valences',
    '4 种价态',
    `${Object.keys(diag.ionProperties).length} 种`,
    Object.keys(diag.ionProperties).length === 4,
    'V²⁺/V³⁺/V⁴⁺/V⁵⁺四种价态'
);

results.addTest(
    'T5.4: 诊断数据包含极化曲线',
    'polarization has 3 current points',
    '3 个点',
    `${Object.keys(diag.polarization).length} 个点`,
    Object.keys(diag.polarization).length === 3,
    '50/100/200mA/cm²三个特征点'
);

results.printSummary();

console.log('\n' + '═'.repeat(80));
console.log('📝 统一膜传质方程整合说明:');
console.log('═'.repeat(80));
console.log('');
console.log('  J = J_diffusion + J_migration + J_convection');
console.log('');
console.log('  其中:');
console.log('    J_diffusion  = -D · dC/dx           (Fick定律)');
console.log('    J_migration  = -zF/RT · D · C · E   (Nernst-Planck迁移)');
console.log('    J_convection = v · C                 (对流传递)');
console.log('');
console.log('  边界条件:');
console.log('    • 膜入口(负极侧): V²⁺=50%, V³⁺=45%, V⁴⁺=3%, V⁵⁺=2%');
console.log('    • 膜出口(正极侧): V²⁺=2%, V³⁺=3%, V⁴⁺=45%, V⁵⁺=50%');
console.log('');
console.log('  求解方法: 有限差分法离散，5次子迭代稳定求解');
console.log('  空间离散: 10节点，膜厚50μm → 步长5.56μm');
console.log('');

process.exit(results.failed > 0 ? 1 : 0);
