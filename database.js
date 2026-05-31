const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'flow_battery.db');
const db = new Database(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS simulation_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_time DATETIME,
    initial_current_density REAL,
    initial_pressure_diff REAL
  );

  CREATE TABLE IF NOT EXISTS parameter_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    current_density REAL NOT NULL,
    pressure_diff REAL NOT NULL,
    FOREIGN KEY (run_id) REFERENCES simulation_runs(id)
  );

  CREATE TABLE IF NOT EXISTS electrolyte_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    pos_v2 REAL NOT NULL,
    pos_v3 REAL NOT NULL,
    pos_v4 REAL NOT NULL,
    pos_v5 REAL NOT NULL,
    neg_v2 REAL NOT NULL,
    neg_v3 REAL NOT NULL,
    neg_v4 REAL NOT NULL,
    neg_v5 REAL NOT NULL,
    capacity_fade REAL NOT NULL,
    cross_contamination REAL NOT NULL,
    capacity_fade_rate REAL NOT NULL DEFAULT 0,
    crossover_rate_v2 REAL NOT NULL DEFAULT 0,
    crossover_rate_v3 REAL NOT NULL DEFAULT 0,
    crossover_rate_v4 REAL NOT NULL DEFAULT 0,
    crossover_rate_v5 REAL NOT NULL DEFAULT 0,
    membrane_polarization REAL NOT NULL DEFAULT 1,
    energy_efficiency REAL NOT NULL DEFAULT 100,
    FOREIGN KEY (run_id) REFERENCES simulation_runs(id)
  );

  CREATE TABLE IF NOT EXISTS membrane_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    node_index INTEGER NOT NULL,
    position_um REAL NOT NULL,
    v2_concentration REAL NOT NULL,
    v3_concentration REAL NOT NULL,
    v4_concentration REAL NOT NULL,
    v5_concentration REAL NOT NULL,
    FOREIGN KEY (run_id) REFERENCES simulation_runs(id)
  );

  CREATE TABLE IF NOT EXISTS capacity_recovery_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    recovery_method TEXT NOT NULL,
    capacity_before REAL NOT NULL,
    capacity_after REAL NOT NULL,
    recovery_efficiency REAL NOT NULL,
    FOREIGN KEY (run_id) REFERENCES simulation_runs(id)
  );
`);

function startNewRun(currentDensity, pressureDiff) {
  const stmt = db.prepare('INSERT INTO simulation_runs (initial_current_density, initial_pressure_diff) VALUES (?, ?)');
  const result = stmt.run(currentDensity, pressureDiff);
  return result.lastInsertRowid;
}

function endRun(runId) {
  const stmt = db.prepare('UPDATE simulation_runs SET end_time = CURRENT_TIMESTAMP WHERE id = ?');
  stmt.run(runId);
}

function logParameter(runId, currentDensity, pressureDiff) {
  const stmt = db.prepare('INSERT INTO parameter_logs (run_id, current_density, pressure_diff) VALUES (?, ?, ?)');
  stmt.run(runId, currentDensity, pressureDiff);
}

function saveSnapshot(runId, snapshot) {
  const stmt = db.prepare(`
    INSERT INTO electrolyte_snapshots 
    (run_id, pos_v2, pos_v3, pos_v4, pos_v5, neg_v2, neg_v3, neg_v4, neg_v5, 
     capacity_fade, cross_contamination, capacity_fade_rate,
     crossover_rate_v2, crossover_rate_v3, crossover_rate_v4, crossover_rate_v5,
     membrane_polarization, energy_efficiency)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    runId,
    snapshot.posV2, snapshot.posV3, snapshot.posV4, snapshot.posV5,
    snapshot.negV2, snapshot.negV3, snapshot.negV4, snapshot.negV5,
    snapshot.capacityFade, snapshot.crossContamination,
    snapshot.capacityFadeRate || 0,
    snapshot.crossoverRateV2 || 0, snapshot.crossoverRateV3 || 0,
    snapshot.crossoverRateV4 || 0, snapshot.crossoverRateV5 || 0,
    snapshot.membranePolarization || 1,
    snapshot.energyEfficiency || 100
  );
}

function saveMembraneProfile(runId, profileData) {
  const stmt = db.prepare(`
    INSERT INTO membrane_profiles 
    (run_id, node_index, position_um, v2_concentration, v3_concentration, 
     v4_concentration, v5_concentration)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertMany = db.transaction((profiles) => {
    for (const profile of profiles) {
      stmt.run(
        runId,
        profile.nodeIndex, profile.positionUm,
        profile.v2, profile.v3, profile.v4, profile.v5
      );
    }
  });
  insertMany(profileData);
}

function getMembraneProfiles(runId) {
  const stmt = db.prepare(`
    SELECT * FROM membrane_profiles 
    WHERE run_id = ? 
    ORDER BY timestamp ASC, node_index ASC
  `);
  return stmt.all(runId);
}

function logCapacityRecovery(runId, method, capacityBefore, capacityAfter) {
  const efficiency = ((capacityAfter - capacityBefore) / Math.max(100 - capacityBefore, 1)) * 100;
  const stmt = db.prepare(`
    INSERT INTO capacity_recovery_logs
    (run_id, recovery_method, capacity_before, capacity_after, recovery_efficiency)
    VALUES (?, ?, ?, ?, ?)
  `);
  return stmt.run(runId, method, capacityBefore, capacityAfter, efficiency);
}

function getCapacityRecoveryHistory(runId) {
  const stmt = db.prepare(`
    SELECT * FROM capacity_recovery_logs 
    WHERE run_id = ? 
    ORDER BY timestamp ASC
  `);
  return stmt.all(runId);
}

function getTimeSeriesData(runId) {
  const snapshots = getRunSnapshots(runId);
  return snapshots.map((s, i) => ({
    index: i,
    timestamp: s.timestamp,
    timeHours: i * 5 / 3600,
    posV2: s.pos_v2, posV3: s.pos_v3, posV4: s.pos_v4, posV5: s.pos_v5,
    negV2: s.neg_v2, negV3: s.neg_v3, negV4: s.neg_v4, negV5: s.neg_v5,
    capacityFade: s.capacity_fade,
    capacityFadeRate: s.capacity_fade_rate,
    crossContamination: s.cross_contamination,
    crossoverRates: {
      v2: s.crossover_rate_v2,
      v3: s.crossover_rate_v3,
      v4: s.crossover_rate_v4,
      v5: s.crossover_rate_v5
    },
    membranePolarization: s.membrane_polarization,
    energyEfficiency: s.energy_efficiency
  }));
}

function getRunHistory() {
  const stmt = db.prepare('SELECT * FROM simulation_runs ORDER BY start_time DESC LIMIT 20');
  return stmt.all();
}

function getRunSnapshots(runId) {
  const stmt = db.prepare('SELECT * FROM electrolyte_snapshots WHERE run_id = ? ORDER BY timestamp ASC');
  return stmt.all(runId);
}

function getRunParameters(runId) {
  const stmt = db.prepare('SELECT * FROM parameter_logs WHERE run_id = ? ORDER BY timestamp ASC');
  return stmt.all(runId);
}

module.exports = {
  startNewRun,
  endRun,
  logParameter,
  saveSnapshot,
  saveMembraneProfile,
  getRunHistory,
  getRunSnapshots,
  getRunParameters,
  getMembraneProfiles,
  getTimeSeriesData,
  logCapacityRecovery,
  getCapacityRecoveryHistory
};
