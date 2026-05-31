# 🔋 液流电池电解液交叉污染模拟系统 v2.0

全栈液流电池交叉污染模拟器，基于统一Nernst-Planck膜传质方程，支持实时离子迁移动画、交叉污染预警和容量恢复策略。

![Version](https://img.shields.io/badge/version-2.0.0-blue)
![Node.js](https://img.shields.io/badge/Node.js-18+-green)
![Docker](https://img.shields.io/badge/Docker-Compose-blue)

---

## ✨ 核心特性

### 🧪 科学模型
- **统一Nernst-Planck膜传质方程**：扩散 + 迁移 + 对流三传质机制耦合
- **四价态钒离子独立扩散系数**：V²⁺, V³⁺, V⁴⁺(VO²⁺), V⁵⁺(VO₂⁺)
- **膜内浓度剖面节点求解**：10节点有限差分法
- **浓差极化与极限电流模型**：边界层厚度动态计算
- **副反应与容量衰减耦合**：交叉污染导致的自放电效应

### 🎨 前端可视化
- Canvas实时离子穿越动画
- **膜内浓度剖面动态曲线**
- **交叉污染智能预警系统**
- 状态颜色编码（正常/警告/危险）
- 性能指标实时显示

### 💾 后端数据
- SQLite持久化存储
- **分价态浓度时间序列**
- 容量衰减率实时记录
- 膜极化因子追踪
- 容量恢复操作日志

### 🐳 Docker部署
- 一键部署：`docker-compose up -d`
- Nginx反向代理 + Node.js后端
- 数据卷持久化
- 健康检查自动重启

---

## 🚀 快速开始

### 方式一：Docker Compose（推荐）

```bash
# 启动服务
docker-compose up -d

# 查看状态
docker-compose ps

# 查看日志
docker-compose logs -f flow-battery-sim

# 停止服务
docker-compose down
```

访问：http://localhost

### 方式二：本地运行

```bash
# 安装依赖
npm install

# 启动服务
npm start
```

访问：http://localhost:3000

---

## 🎛️ 操作指南

### 控制面板

| 参数 | 范围 | 说明 |
|------|------|------|
| ⚡ 电流密度 | 10-200 mA/cm² | 影响浓差极化和副反应速率 |
| 🌊 压差 | 0-50 kPa | 影响对流驱动的离子渗漏 |

> **渗透压阈值**: 2.5 kPa，低于此值只有扩散驱动传质

### 运行控制
- **▶ 开始模拟**：启动实时模拟
- **⏹ 停止**：暂停模拟
- **↺ 重置**：恢复初始状态

### 实时监测指标
| 指标 | 警告阈值 | 危险阈值 |
|------|---------|---------|
| 交叉污染率 | > 8% | > 15% |
| 容量衰减 | > 10% | > 20% |
| 浓差极化因子 | > 1.8x | > 2.5x |
| 能量效率 | < 85% | < 75% |

---

## 🔧 容量恢复策略

当检测到容量衰减或交叉污染时，可采用以下恢复策略：

### ⚖️ 电解液重平衡 (Electrolyte Rebalance)
- **效果**：容量恢复约30%
- **原理**：将正负极电解液混合，重新分配各价态钒离子浓度
- **适用场景**：交叉污染初期，价态失衡为主
- **操作**：点击「电解液重平衡」按钮

### ⚡ 电解再生 (Electrolytic Regeneration)
- **效果**：容量恢复约50%
- **原理**：外接电源进行电解
  - 正极：V³⁺ → V⁵⁺ + 2e⁻ (氧化)
  - 负极：V⁴⁺ + e⁻ → V²⁺ (还原)
- **适用场景**：中度容量衰减，副反应产物积累
- **操作**：点击「电解再生」按钮

### 🔄 电解液更换 (Full Replacement)
- **效果**：容量恢复约95%
- **原理**：更换全新电解液，彻底消除交叉污染
- **适用场景**：严重污染或长期运行后
- **操作**：点击「更换电解液」按钮

### 🚿 膜冲洗 (Membrane Flush)
- **效果**：容量恢复约10%
- **原理**：冲洗离子交换膜表面，清除吸附的钒离子
- **适用场景**：轻度膜污染，预防性维护
- **操作**：点击「膜冲洗」按钮

---

## 📊 数据结构

### 电解液组成时间序列

```javascript
// GET /api/runs/:id/timeseries
{
  "index": 0,
  "timestamp": "2024-01-01T00:00:00Z",
  "posV2": 0.02, "posV3": 0.03, "posV4": 0.45, "posV5": 0.50,
  "negV2": 0.50, "negV3": 0.45, "negV4": 0.03, "negV5": 0.02,
  "capacityFade": 0.5,
  "capacityFadeRate": 0.012,
  "crossContamination": 2.3,
  "crossoverRates": {
    "v2": 0.005, "v3": 0.003, "v4": 0.002, "v5": 0.004
  },
  "membranePolarization": 1.25,
  "energyEfficiency": 92.5
}
```

### 膜内浓度剖面数据

```javascript
// GET /api/runs/:id/membrane-profile
{
  "node_index": 0,
  "position_um": 0,
  "v2_concentration": 0.50,
  "v3_concentration": 0.45,
  "v4_concentration": 0.03,
  "v5_concentration": 0.02
}
```

### 容量恢复日志

```javascript
// GET /api/runs/:id/recovery
{
  "recovery_method": "electrolyte_rebalance",
  "capacity_before": 85.0,
  "capacity_after": 89.5,
  "recovery_efficiency": 30.0
}
```

---

## 🔌 API 接口

### 模拟控制
| 方法 | 端点 | 说明 |
|------|------|------|
| POST | `/api/runs/start` | 开始新模拟 |
| POST | `/api/runs/:id/end` | 结束模拟 |
| POST | `/api/runs/:id/snapshots` | 保存电解液快照 |
| POST | `/api/runs/:id/recovery` | 记录容量恢复操作 |

### 数据查询
| 方法 | 端点 | 说明 |
|------|------|------|
| GET | `/health` | 健康检查 |
| GET | `/api/runs` | 获取模拟历史 |
| GET | `/api/runs/:id/timeseries` | 分价态时间序列 |
| GET | `/api/runs/:id/membrane-profile` | 膜内浓度剖面 |
| GET | `/api/runs/:id/recovery` | 容量恢复历史 |
| GET | `/api/model-info` | 模型信息 |

---

## 🧬 钒离子价态说明

| 价态 | 水合形式 | 颜色 | 电极 | 说明 |
|------|---------|------|------|------|
| V²⁺ | 二价钒离子 | 🔵 深蓝 | 负极 | 还原态活性物质 |
| V³⁺ | 三价钒离子 | 🟢 浅绿 | 负极 | 放电产物 |
| V⁴⁺ | VO²⁺ 氧钒离子 | 🟡 蓝色 | 正极 | 放电产物 |
| V⁵⁺ | VO₂⁺ 二氧钒离子 | 🟠 黄色 | 正极 | 氧化态活性物质 |

### 电极反应
**放电时：**
- 负极：V²⁺ → V³⁺ + e⁻
- 正极：VO₂⁺ + 2H⁺ + e⁻ → VO²⁺ + H₂O

**充电时：**
- 负极：V³⁺ + e⁻ → V²⁺
- 正极：VO²⁺ + H₂O → VO₂⁺ + 2H⁺ + e⁻

---

## 📐 统一膜传质方程

### Nernst-Planck 方程
```
J = J_diffusion + J_migration + J_convection

J_diffusion = -D · dC/dx           (Fick定律)
J_migration = -zF/RT · D · C · E   (电场迁移)
J_convection = v · C                 (对流传递)
```

### 浓差极化模型
```
i_L = nFDC_0 / δ
η_conc = (RT/nF) · ln(1 - i/i_L)
```

### 容量衰减计算
```
dC/dt = k_crossover · (C_pos - C_neg)
Capacity_fade = ∫ dC/dt · dt
```

---

## 🐳 Docker 配置说明

### 服务架构
```
┌─────────────────────────────────────────┐
│           Nginx :80                     │
│           (反向代理/负载均衡)            │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────▼──────────────────────┐
│      Node.js 后端 :3000                 │
│      Express + SQLite                   │
│      数据卷: flow-battery-data          │
└─────────────────────────────────────────┘
```

### 环境变量
| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | 3000 | 后端服务端口 |
| `NODE_ENV` | production | 运行环境 |
| `DB_PATH` | /app/data/flow_battery.db | 数据库路径 |

### 健康检查
- 端点：`/health`
- 间隔：30秒
- 超时：10秒
- 重试：3次

---

## 🛠️ 技术栈

**前端：**
- 原生 JavaScript (ES6+)
- Canvas 2D API
- CSS3 动画

**后端：**
- Node.js + Express
- better-sqlite3 (同步SQLite)
- CORS 中间件

**部署：**
- Docker + Docker Compose
- Nginx 反向代理
- 健康检查机制

---

## 📈 性能优化建议

### 减小交叉污染
1. **降低压差**：保持渗透压平衡
2. **控制电流密度**：避免超过极限电流
3. **定期膜冲洗**：清除膜表面吸附离子
4. **使用高选择性膜**：降低钒离子渗透率

### 延长电解液寿命
1. **运行温度控制**：25-40°C
2. **避免过充过放**：SOC 20%-80%
3. **惰性气体保护**：防止空气氧化
4. **定期重平衡**：每100-200循环一次

### 能量效率优化
1. **最佳电流密度**：50-80 mA/cm²
2. **减小电极间距**：降低欧姆阻抗
3. **优化电解液流速**：权衡泵耗与传质
4. **热管理**：维持恒温操作

---

## 🐛 问题排查

### 模拟无法启动
1. 检查端口3000是否被占用
2. 查看Docker日志：`docker-compose logs`
3. 确认Node.js版本 >= 18

### 数据不保存
1. 检查数据库文件权限
2. Docker部署确认数据卷已挂载
3. 查看后端错误日志

### 动画卡顿
1. 降低浏览器标签页数量
2. 确认GPU硬件加速已启用
3. 使用Chrome/Edge浏览器效果最佳

---

## 📄 许可证

MIT License

---

## 🤝 贡献

欢迎提交Issue和Pull Request！

---

## 📞 技术支持

如有问题，请查看：
1. 本文档的问题排查部分
2. Docker日志：`docker-compose logs`
3. 浏览器控制台：F12 → Console

---

**版本历史：**
- v2.0.0 (2024)：统一Nernst-Planck模型、膜内剖面、预警系统、Docker部署
- v1.0.0：基础交叉污染模拟
