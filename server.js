const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  try {
    const runs = db.getRunHistory();
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      database: 'connected',
      totalRuns: runs.length
    });
  } catch (e) {
    res.status(503).json({
      status: 'unhealthy',
      error: e.message
    });
  }
});

app.post('/api/runs/start', (req, res) => {
  const { currentDensity, pressureDiff } = req.body;
  const runId = db.startNewRun(currentDensity, pressureDiff);
  res.json({ runId });
});

app.post('/api/runs/:id/end', (req, res) => {
  const { id } = req.params;
  db.endRun(id);
  res.json({ success: true });
});

app.post('/api/runs/:id/parameters', (req, res) => {
  const { id } = req.params;
  const { currentDensity, pressureDiff } = req.body;
  db.logParameter(id, currentDensity, pressureDiff);
  res.json({ success: true });
});

app.post('/api/runs/:id/snapshots', (req, res) => {
  const { id } = req.params;
  const snapshot = req.body;
  db.saveSnapshot(id, snapshot);
  res.json({ success: true });
});

app.post('/api/runs/:id/membrane-profile', (req, res) => {
  const { id } = req.params;
  const profileData = req.body;
  db.saveMembraneProfile(id, profileData);
  res.json({ success: true });
});

app.post('/api/runs/:id/recovery', (req, res) => {
  const { id } = req.params;
  const { method, capacityBefore, capacityAfter } = req.body;
  db.logCapacityRecovery(id, method, capacityBefore, capacityAfter);
  res.json({ success: true });
});

app.get('/api/runs', (req, res) => {
  const runs = db.getRunHistory();
  res.json(runs);
});

app.get('/api/runs/:id/snapshots', (req, res) => {
  const { id } = req.params;
  const snapshots = db.getRunSnapshots(id);
  res.json(snapshots);
});

app.get('/api/runs/:id/parameters', (req, res) => {
  const { id } = req.params;
  const parameters = db.getRunParameters(id);
  res.json(parameters);
});

app.get('/api/runs/:id/timeseries', (req, res) => {
  const { id } = req.params;
  const timeseries = db.getTimeSeriesData(id);
  res.json(timeseries);
});

app.get('/api/runs/:id/membrane-profile', (req, res) => {
  const { id } = req.params;
  const profiles = db.getMembraneProfiles(id);
  res.json(profiles);
});

app.get('/api/runs/:id/recovery', (req, res) => {
  const { id } = req.params;
  const recovery = db.getCapacityRecoveryHistory(id);
  res.json(recovery);
});

app.get('/api/model-info', (req, res) => {
  res.json({
    name: '液流电池电解液交叉污染模拟系统',
    version: '2.0.0',
    model: '统一Nernst-Planck膜传质方程',
    features: [
      '四价态钒离子独立扩散系数',
      '膜内浓度剖面节点求解',
      '浓差极化与极限电流模型',
      '副反应与容量衰减耦合',
      'Docker Compose一键部署'
    ]
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`液流电池模拟服务器 v2.0.0 运行在 http://localhost:${PORT}`);
  console.log(`健康检查: http://localhost:${PORT}/health`);
});
