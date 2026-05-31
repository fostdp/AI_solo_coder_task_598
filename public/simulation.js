class FlowBatterySimulation {
    constructor() {
        this.canvas = document.getElementById('batteryCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.resizeCanvas();
        
        this.profileCanvas = document.getElementById('profileCanvas');
        this.profileCtx = this.profileCanvas.getContext('2d');
        this.resizeProfileCanvas();
        
        this.isRunning = false;
        this.runId = null;
        this.startTime = 0;
        this.elapsedTime = 0;
        this.lastSaveTime = 0;
        
        this.currentDensity = 50;
        this.pressureDiff = 10;
        
        this.membraneX = 0;
        
        this.ions = {
            pos: [],
            neg: [],
            crossing: []
        };
        
        this.electrolyte = {
            pos: { V2: 0.02, V3: 0.03, V4: 0.45, V5: 0.50 },
            neg: { V2: 0.50, V3: 0.45, V4: 0.03, V5: 0.02 }
        };
        
        this.capacityFade = 0;
        this.crossContamination = 0;
        this.energyEfficiency = 100;
        this.membranePolarizationFactor = 1.0;
        this.boundaryLayer = 1.0;
        this.capacityFadeRate = 0;
        
        this.membraneProfile = {
            nodes: 10,
            V2: [],
            V3: [],
            V4: [],
            V5: []
        };
        this.initMembraneProfile();
        
        this.alerts = [];
        
        this.initEventListeners();
        this.initIons();
        this.animate();
    }
    
    resizeProfileCanvas() {
        const rect = this.profileCanvas.getBoundingClientRect();
        this.profileCanvas.width = rect.width * window.devicePixelRatio;
        this.profileCanvas.height = rect.height * window.devicePixelRatio;
        this.profileCtx.scale(window.devicePixelRatio, window.devicePixelRatio);
        this.profileWidth = rect.width;
        this.profileHeight = rect.height;
    }
    
    initMembraneProfile() {
        for (let i = 0; i < this.membraneProfile.nodes; i++) {
            const ratio = i / (this.membraneProfile.nodes - 1);
            this.membraneProfile.V2[i] = this.electrolyte.neg.V2 * (1 - ratio) + this.electrolyte.pos.V2 * ratio;
            this.membraneProfile.V3[i] = this.electrolyte.neg.V3 * (1 - ratio) + this.electrolyte.pos.V3 * ratio;
            this.membraneProfile.V4[i] = this.electrolyte.neg.V4 * (1 - ratio) + this.electrolyte.pos.V4 * ratio;
            this.membraneProfile.V5[i] = this.electrolyte.neg.V5 * (1 - ratio) + this.electrolyte.pos.V5 * ratio;
        }
    }
    
    resizeCanvas() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width * window.devicePixelRatio;
        this.canvas.height = rect.height * window.devicePixelRatio;
        this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        this.displayWidth = rect.width;
        this.displayHeight = rect.height;
        this.membraneX = this.displayWidth / 2;
    }
    
    initEventListeners() {
        window.addEventListener('resize', () => this.resizeCanvas());
        
        document.getElementById('startBtn').addEventListener('click', () => this.start());
        document.getElementById('stopBtn').addEventListener('click', () => this.stop());
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
        
        const currentSlider = document.getElementById('currentDensity');
        const pressureSlider = document.getElementById('pressureDiff');
        
        currentSlider.addEventListener('input', (e) => {
            this.currentDensity = parseFloat(e.target.value);
            document.getElementById('currentValue').textContent = this.currentDensity;
            if (this.isRunning && this.runId) {
                this.logParameters();
            }
        });
        
        pressureSlider.addEventListener('input', (e) => {
            this.pressureDiff = parseFloat(e.target.value);
            document.getElementById('pressureValue').textContent = this.pressureDiff;
            if (this.isRunning && this.runId) {
                this.logParameters();
            }
        });
        
        document.getElementById('toggleHistory').addEventListener('click', () => {
            const panel = document.getElementById('historyPanel');
            panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
            this.loadHistory();
        });
        
        document.getElementById('rebalanceBtn').addEventListener('click', () => this.performRecovery('electrolyte_rebalance'));
        document.getElementById('electrolysisBtn').addEventListener('click', () => this.performRecovery('electrolytic_regeneration'));
        document.getElementById('replaceBtn').addEventListener('click', () => this.performRecovery('full_replacement'));
        document.getElementById('flushBtn').addEventListener('click', () => this.performRecovery('membrane_flush'));
    }
    
    initIons() {
        this.ions.pos = [];
        this.ions.neg = [];
        this.ions.crossing = [];
        
        const posIonCount = 60;
        const negIonCount = 60;
        
        for (let i = 0; i < posIonCount; i++) {
            this.ions.pos.push(this.createIon('pos'));
        }
        
        for (let i = 0; i < negIonCount; i++) {
            this.ions.neg.push(this.createIon('neg'));
        }
    }
    
    createIon(side) {
        const valence = this.getRandomValence(side);
        return {
            x: side === 'pos' 
                ? this.membraneX + 30 + Math.random() * (this.displayWidth - this.membraneX - 60)
                : 30 + Math.random() * (this.membraneX - 60),
            y: 50 + Math.random() * (this.displayHeight - 100),
            vx: (Math.random() - 0.5) * 2,
            vy: (Math.random() - 0.5) * 2,
            valence: valence,
            radius: 6 + valence * 1.5,
            side: side,
            opacity: 0.8 + Math.random() * 0.2
        };
    }
    
    getRandomValence(side) {
        const electro = this.electrolyte[side];
        const r = Math.random();
        let cumulative = 0;
        
        for (let v = 2; v <= 5; v++) {
            cumulative += electro[`V${v}`];
            if (r < cumulative) return v;
        }
        return side === 'pos' ? 5 : 2;
    }
    
    getIonColor(valence) {
        const colors = {
            2: '#8b5cf6',
            3: '#3b82f6',
            4: '#10b981',
            5: '#f59e0b'
        };
        return colors[valence] || '#ffffff';
    }
    
    async start() {
        if (this.isRunning) return;
        
        try {
            const response = await fetch('/api/runs/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    currentDensity: this.currentDensity,
                    pressureDiff: this.pressureDiff
                })
            });
            const data = await response.json();
            this.runId = data.runId;
        } catch (e) {
            console.log('无法连接服务器，运行在离线模式');
        }
        
        this.isRunning = true;
        this.startTime = Date.now() - this.elapsedTime;
        this.lastSaveTime = Date.now();
        this.updateStatus('运行中', '#10b981');
    }
    
    async stop() {
        if (!this.isRunning) return;
        
        this.isRunning = false;
        this.elapsedTime = Date.now() - this.startTime;
        
        if (this.runId) {
            try {
                await fetch(`/api/runs/${this.runId}/end`, { method: 'POST' });
            } catch (e) {}
        }
        
        this.updateStatus('已停止', '#ffd93d');
    }
    
    reset() {
        this.stop();
        this.runId = null;
        this.elapsedTime = 0;
        
        this.electrolyte = {
            pos: { V2: 0.02, V3: 0.03, V4: 0.45, V5: 0.50 },
            neg: { V2: 0.50, V3: 0.45, V4: 0.03, V5: 0.02 }
        };
        
        this.capacityFade = 0;
        this.crossContamination = 0;
        this.energyEfficiency = 100;
        this.membranePolarizationFactor = 1.0;
        this.boundaryLayer = 1.0;
        this.capacityFadeRate = 0;
        
        this.initMembraneProfile();
        this.clearAlerts();
        this.initIons();
        this.updateStatus('已停止', '#ffd93d');
        this.updateDisplay();
    }
    
    async performRecovery(method) {
        if (!this.runId) {
            alert('请先开始模拟！');
            return;
        }
        
        const capacityBefore = 100 - this.capacityFade;
        let recoveryEfficiency = 0;
        
        switch (method) {
            case 'electrolyte_rebalance':
                this.electrolyte.pos.V2 = (this.electrolyte.pos.V2 + this.electrolyte.neg.V2) / 2;
                this.electrolyte.pos.V3 = (this.electrolyte.pos.V3 + this.electrolyte.neg.V3) / 2;
                this.electrolyte.pos.V4 = (this.electrolyte.pos.V4 + this.electrolyte.neg.V4) / 2;
                this.electrolyte.pos.V5 = (this.electrolyte.pos.V5 + this.electrolyte.neg.V5) / 2;
                this.electrolyte.neg = { ...this.electrolyte.pos };
                this.capacityFade *= 0.7;
                recoveryEfficiency = 0.3;
                alert('⚖️ 电解液重平衡完成！\n容量恢复约30%\n原理: 正负极电解液混合重新分配钒离子价态');
                break;
                
            case 'electrolytic_regeneration':
                this.electrolyte.pos.V5 = Math.min(0.55, this.electrolyte.pos.V5 * 1.15);
                this.electrolyte.pos.V4 = this.electrolyte.pos.V4 * 0.85;
                this.electrolyte.neg.V2 = Math.min(0.55, this.electrolyte.neg.V2 * 1.15);
                this.electrolyte.neg.V3 = this.electrolyte.neg.V3 * 0.85;
                this.capacityFade *= 0.5;
                recoveryEfficiency = 0.5;
                alert('⚡ 电解再生完成！\n容量恢复约50%\n原理: 外接电源电解，将V³⁺氧化为V⁵⁺，V⁴⁺还原为V²⁺');
                break;
                
            case 'full_replacement':
                this.electrolyte = {
                    pos: { V2: 0.02, V3: 0.03, V4: 0.45, V5: 0.50 },
                    neg: { V2: 0.50, V3: 0.45, V4: 0.03, V5: 0.02 }
                };
                this.capacityFade = 0;
                this.crossContamination *= 0.1;
                recoveryEfficiency = 0.95;
                alert('🔄 电解液更换完成！\n容量恢复约95%\n原理: 更换全新电解液，彻底消除交叉污染');
                break;
                
            case 'membrane_flush':
                this.initMembraneProfile();
                this.crossContamination *= 0.8;
                this.capacityFade *= 0.9;
                recoveryEfficiency = 0.1;
                alert('🚿 膜冲洗完成！\n容量恢复约10%\n原理: 冲洗离子交换膜表面，清除吸附的钒离子');
                break;
        }
        
        this.normalizeElectrolyte();
        this.initMembraneProfile();
        const capacityAfter = 100 - this.capacityFade;
        
        try {
            await fetch(`/api/runs/${this.runId}/recovery`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ method, capacityBefore, capacityAfter })
            });
        } catch (e) {}
        
        this.updateDisplay();
    }
    
    normalizeElectrolyte() {
        const posTotal = this.electrolyte.pos.V2 + this.electrolyte.pos.V3 + 
                        this.electrolyte.pos.V4 + this.electrolyte.pos.V5;
        const negTotal = this.electrolyte.neg.V2 + this.electrolyte.neg.V3 + 
                        this.electrolyte.neg.V4 + this.electrolyte.neg.V5;
        
        [2, 3, 4, 5].forEach(v => {
            this.electrolyte.pos[`V${v}`] /= posTotal;
            this.electrolyte.neg[`V${v}`] /= negTotal;
        });
    }
    
    checkAlerts() {
        this.alerts = [];
        
        if (this.crossContamination > 15) {
            this.alerts.push({
                type: 'danger',
                message: `交叉污染严重 (${this.crossContamination.toFixed(1)}%)，建议立即执行电解液再生`
            });
        } else if (this.crossContamination > 8) {
            this.alerts.push({
                type: 'warning',
                message: `交叉污染较高 (${this.crossContamination.toFixed(1)}%)，建议考虑膜冲洗`
            });
        }
        
        if (this.capacityFade > 20) {
            this.alerts.push({
                type: 'danger',
                message: `容量衰减严重 (${this.capacityFade.toFixed(1)}%)，建议更换电解液`
            });
        } else if (this.capacityFade > 10) {
            this.alerts.push({
                type: 'warning',
                message: `容量衰减明显 (${this.capacityFade.toFixed(1)}%)，建议电解液重平衡`
            });
        }
        
        if (this.membranePolarizationFactor > 2.5) {
            this.alerts.push({
                type: 'danger',
                message: `浓差极化严重 (${this.membranePolarizationFactor.toFixed(2)}x)，建议降低电流密度`
            });
        } else if (this.membranePolarizationFactor > 1.8) {
            this.alerts.push({
                type: 'warning',
                message: `浓差极化加剧 (${this.membranePolarizationFactor.toFixed(2)}x)，注意控制负载`
            });
        }
        
        if (this.energyEfficiency < 75) {
            this.alerts.push({
                type: 'danger',
                message: `能量效率过低 (${this.energyEfficiency.toFixed(1)}%)，系统性能下降`
            });
        }
        
        this.updateAlertPanel();
    }
    
    updateAlertPanel() {
        const panel = document.getElementById('alertPanel');
        const itemsContainer = document.getElementById('alertItems');
        
        if (this.alerts.length === 0) {
            panel.classList.remove('active');
            return;
        }
        
        panel.classList.add('active');
        itemsContainer.innerHTML = this.alerts.map(alert => 
            `<div class="alert-item ${alert.type}">${alert.message}</div>`
        ).join('');
    }
    
    clearAlerts() {
        this.alerts = [];
        this.updateAlertPanel();
    }
    
    updateMembraneProfile() {
        const effect = this.membranePolarizationFactor;
        
        for (let i = 0; i < this.membraneProfile.nodes; i++) {
            const ratio = i / (this.membraneProfile.nodes - 1);
            const boundaryFactor = 1 + (effect - 1) * Math.sin(ratio * Math.PI);
            
            this.membraneProfile.V2[i] = (this.electrolyte.neg.V2 * (1 - ratio) + this.electrolyte.pos.V2 * ratio) * boundaryFactor;
            this.membraneProfile.V3[i] = (this.electrolyte.neg.V3 * (1 - ratio) + this.electrolyte.pos.V3 * ratio) * boundaryFactor;
            this.membraneProfile.V4[i] = (this.electrolyte.neg.V4 * (1 - ratio) + this.electrolyte.pos.V4 * ratio) * boundaryFactor;
            this.membraneProfile.V5[i] = (this.electrolyte.neg.V5 * (1 - ratio) + this.electrolyte.pos.V5 * ratio) * boundaryFactor;
        }
    }
    
    drawMembraneProfile() {
        const ctx = this.profileCtx;
        const w = this.profileWidth;
        const h = this.profileHeight;
        const padding = 10;
        
        ctx.clearRect(0, 0, w, h);
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fillRect(0, 0, w, h);
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.font = '10px Arial';
        ctx.fillText('负极', 5, 15);
        ctx.fillText('正极', w - 30, 15);
        
        const colors = {
            V2: '#8b5cf6',
            V3: '#3b82f6',
            V4: '#10b981',
            V5: '#f59e0b'
        };
        
        const plotHeight = h - padding * 2;
        const plotWidth = w - padding * 2;
        
        ['V2', 'V3', 'V4', 'V5'].forEach((v, vi) => {
            ctx.beginPath();
            ctx.strokeStyle = colors[v];
            ctx.lineWidth = 2;
            
            for (let i = 0; i < this.membraneProfile.nodes; i++) {
                const x = padding + (i / (this.membraneProfile.nodes - 1)) * plotWidth;
                const value = this.membraneProfile[v][i];
                const y = h - padding - value * plotHeight * 2;
                
                if (i === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }
            }
            ctx.stroke();
        });
        
        ctx.font = '9px Arial';
        let legendX = w - 120;
        ['V2', 'V3', 'V4', 'V5'].forEach((v, vi) => {
            ctx.fillStyle = colors[v];
            ctx.fillRect(legendX, 5 + vi * 12, 8, 8);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
            ctx.fillText(v, legendX + 12, 12 + vi * 12);
        });
    }
    
    async logParameters() {
        if (!this.runId) return;
        try {
            await fetch(`/api/runs/${this.runId}/parameters`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    currentDensity: this.currentDensity,
                    pressureDiff: this.pressureDiff
                })
            });
        } catch (e) {}
    }
    
    async saveSnapshot() {
        if (!this.runId) return;
        
        const crossoverRateV2 = (this.electrolyte.pos.V2 - 0.02) * 100;
        const crossoverRateV3 = (this.electrolyte.pos.V3 - 0.03) * 100;
        const crossoverRateV4 = (this.electrolyte.neg.V4 - 0.03) * 100;
        const crossoverRateV5 = (this.electrolyte.neg.V5 - 0.02) * 100;
        
        const snapshot = {
            posV2: this.electrolyte.pos.V2,
            posV3: this.electrolyte.pos.V3,
            posV4: this.electrolyte.pos.V4,
            posV5: this.electrolyte.pos.V5,
            negV2: this.electrolyte.neg.V2,
            negV3: this.electrolyte.neg.V3,
            negV4: this.electrolyte.neg.V4,
            negV5: this.electrolyte.neg.V5,
            capacityFade: this.capacityFade,
            crossContamination: this.crossContamination,
            capacityFadeRate: this.capacityFadeRate,
            crossoverRateV2: crossoverRateV2,
            crossoverRateV3: crossoverRateV3,
            crossoverRateV4: crossoverRateV4,
            crossoverRateV5: crossoverRateV5,
            membranePolarization: this.membranePolarizationFactor,
            energyEfficiency: this.energyEfficiency
        };
        
        try {
            await fetch(`/api/runs/${this.runId}/snapshots`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(snapshot)
            });
        } catch (e) {}
    }
    
    updateSimulation(deltaTime) {
        if (!this.isRunning) return;
        
        const dt = deltaTime / 1000;
        
        const DIFFUSION_COEFF = 2e-8;
        const CONVECTION_COEFF = 5e-9;
        const OSMOTIC_PRESSURE = 2.5;
        
        const effectivePressure = Math.max(0, this.pressureDiff - OSMOTIC_PRESSURE);
        const convectionTerm = CONVECTION_COEFF * effectivePressure;
        const diffusionTerm = DIFFUSION_COEFF;
        
        const currentEffect = this.currentDensity / 100;
        
        const limitingCurrent = 150;
        const currentRatio = Math.min(this.currentDensity / limitingCurrent, 1.5);
        const concentrationPolarization = 1 / Math.max(1 - currentRatio * 0.6, 0.3);
        
        const boundaryLayerThickness = Math.exp(-currentEffect * 0.8) * 0.5 + 0.5;
        const membraneSurfaceConcEnhance = concentrationPolarization * (2 - boundaryLayerThickness);
        
        const baseCrossRate = (diffusionTerm + convectionTerm) * dt * 15;
        const crossRate = baseCrossRate * membraneSurfaceConcEnhance;
        
        const pressureDirection = effectivePressure > 0 ? 1 : -1;
        const posToNeg = crossRate * (0.5 - pressureDirection * 0.3);
        const negToPos = crossRate * (0.5 + pressureDirection * 0.3);
        
        this.electrolyte.pos.V5 -= posToNeg * this.electrolyte.pos.V5 * membraneSurfaceConcEnhance;
        this.electrolyte.pos.V4 -= posToNeg * this.electrolyte.pos.V4 * 0.6 * membraneSurfaceConcEnhance;
        this.electrolyte.neg.V5 += posToNeg * 0.75;
        this.electrolyte.neg.V4 += posToNeg * 0.25;
        
        this.electrolyte.neg.V2 -= negToPos * this.electrolyte.neg.V2 * membraneSurfaceConcEnhance;
        this.electrolyte.neg.V3 -= negToPos * this.electrolyte.neg.V3 * 0.6 * membraneSurfaceConcEnhance;
        this.electrolyte.pos.V2 += negToPos * 0.75;
        this.electrolyte.pos.V3 += negToPos * 0.25;
        
        const posTotal = this.electrolyte.pos.V2 + this.electrolyte.pos.V3 + this.electrolyte.pos.V4 + this.electrolyte.pos.V5;
        const negTotal = this.electrolyte.neg.V2 + this.electrolyte.neg.V3 + this.electrolyte.neg.V4 + this.electrolyte.neg.V5;
        
        for (let v = 2; v <= 5; v++) {
            this.electrolyte.pos[`V${v}`] /= posTotal;
            this.electrolyte.neg[`V${v}`] /= negTotal;
        }
        
        const sideReaction = currentEffect * dt * 0.006 * concentrationPolarization;
        this.electrolyte.pos.V5 -= sideReaction;
        this.electrolyte.pos.V4 += sideReaction;
        this.electrolyte.neg.V2 -= sideReaction;
        this.electrolyte.neg.V3 += sideReaction;
        
        this.crossContamination = (
            Math.abs(this.electrolyte.pos.V2 - 0.02) +
            Math.abs(this.electrolyte.pos.V3 - 0.03) +
            Math.abs(this.electrolyte.neg.V4 - 0.03) +
            Math.abs(this.electrolyte.neg.V5 - 0.02)
        ) * 100;
        
        this.membranePolarizationFactor = concentrationPolarization;
        this.boundaryLayer = boundaryLayerThickness;
        
        this.capacityFade += (this.crossContamination * dt * 0.0012 * membraneSurfaceConcEnhance);
        this.capacityFade = Math.min(this.capacityFade, 50);
        
        this.energyEfficiency = Math.max(60, 100 - this.capacityFade * 0.8 - this.crossContamination * 0.3 - (concentrationPolarization - 1) * 5);
        
        this.capacityFadeRate = this.crossContamination * dt * 0.0012 * membraneSurfaceConcEnhance;
        
        this.updateIonCrossing(crossRate, effectivePressure);
        this.updateMembraneProfile();
        this.checkAlerts();
        
        const now = Date.now();
        if (now - this.lastSaveTime > 5000) {
            this.saveSnapshot();
            this.lastSaveTime = now;
        }
    }
    
    updateIonCrossing(crossRate, effectivePressure) {
        const crossChance = crossRate * 8;
        const pressureBias = effectivePressure / 50;
        
        let posCrossProb, negCrossProb;
        
        if (effectivePressure <= 0) {
            const diffusionOnlyChance = crossChance * 0.15;
            posCrossProb = diffusionOnlyChance * 0.5;
            negCrossProb = diffusionOnlyChance * 0.5;
        } else {
            posCrossProb = Math.max(0, crossChance * (0.25 - pressureBias * 0.35));
            negCrossProb = Math.max(0, crossChance * (0.25 + pressureBias * 0.35));
        }
        
        this.ions.pos.forEach((ion, idx) => {
            if (Math.random() < posCrossProb) {
                this.startIonCrossing(ion, 'pos', idx);
            }
        });
        
        this.ions.neg.forEach((ion, idx) => {
            if (Math.random() < negCrossProb) {
                this.startIonCrossing(ion, 'neg', idx);
            }
        });
    }
    
    startIonCrossing(ion, fromSide, idx) {
        if (fromSide === 'pos') {
            this.ions.pos.splice(idx, 1);
        } else {
            this.ions.neg.splice(idx, 1);
        }
        
        const crossingIon = {
            ...ion,
            startX: ion.x,
            targetX: fromSide === 'pos' 
                ? 30 + Math.random() * (this.membraneX - 60)
                : this.membraneX + 30 + Math.random() * (this.displayWidth - this.membraneX - 60),
            targetSide: fromSide === 'pos' ? 'neg' : 'pos',
            progress: 0,
            crossing: true
        };
        
        this.ions.crossing.push(crossingIon);
    }
    
    updateIons(deltaTime) {
        const speed = this.isRunning ? 1 + this.currentDensity / 100 : 0.3;
        
        this.ions.pos.forEach(ion => {
            ion.x += ion.vx * speed;
            ion.y += ion.vy * speed;
            
            if (ion.x < this.membraneX + 20 || ion.x > this.displayWidth - 20) {
                ion.vx *= -1;
                ion.x = Math.max(this.membraneX + 20, Math.min(this.displayWidth - 20, ion.x));
            }
            if (ion.y < 20 || ion.y > this.displayHeight - 20) {
                ion.vy *= -1;
                ion.y = Math.max(20, Math.min(this.displayHeight - 20, ion.y));
            }
            
            if (Math.random() < 0.01) {
                ion.vx += (Math.random() - 0.5) * 0.5;
                ion.vy += (Math.random() - 0.5) * 0.5;
            }
        });
        
        this.ions.neg.forEach(ion => {
            ion.x += ion.vx * speed;
            ion.y += ion.vy * speed;
            
            if (ion.x < 20 || ion.x > this.membraneX - 20) {
                ion.vx *= -1;
                ion.x = Math.max(20, Math.min(this.membraneX - 20, ion.x));
            }
            if (ion.y < 20 || ion.y > this.displayHeight - 20) {
                ion.vy *= -1;
                ion.y = Math.max(20, Math.min(this.displayHeight - 20, ion.y));
            }
            
            if (Math.random() < 0.01) {
                ion.vx += (Math.random() - 0.5) * 0.5;
                ion.vy += (Math.random() - 0.5) * 0.5;
            }
        });
        
        for (let i = this.ions.crossing.length - 1; i >= 0; i--) {
            const ion = this.ions.crossing[i];
            ion.progress += deltaTime * 0.002;
            
            ion.x = ion.startX + (ion.targetX - ion.startX) * this.easeInOut(ion.progress);
            ion.y += Math.sin(ion.progress * Math.PI * 4) * 2;
            
            if (ion.progress >= 1) {
                if (ion.targetSide === 'pos') {
                    this.ions.pos.push({
                        ...ion,
                        x: ion.targetX,
                        vx: (Math.random() - 0.5) * 2,
                        vy: (Math.random() - 0.5) * 2,
                        crossing: false
                    });
                } else {
                    this.ions.neg.push({
                        ...ion,
                        x: ion.targetX,
                        vx: (Math.random() - 0.5) * 2,
                        vy: (Math.random() - 0.5) * 2,
                        crossing: false
                    });
                }
                this.ions.crossing.splice(i, 1);
            }
        }
    }
    
    easeInOut(t) {
        return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    }
    
    draw() {
        this.ctx.clearRect(0, 0, this.displayWidth, this.displayHeight);
        
        this.drawElectrode('neg', 0, 30);
        this.drawElectrode('pos', this.displayWidth - 30, this.displayWidth);
        
        this.drawElectrolyte('neg', 30, this.membraneX - 5);
        this.drawElectrolyte('pos', this.membraneX + 5, this.displayWidth - 30);
        
        this.drawMembrane();
        
        this.drawIons(this.ions.neg);
        this.drawIons(this.ions.pos);
        this.drawCrossingIons();
        
        this.drawLabels();
    }
    
    drawElectrode(type, x1, x2) {
        const gradient = this.ctx.createLinearGradient(x1, 0, x2, 0);
        if (type === 'neg') {
            gradient.addColorStop(0, '#2d3748');
            gradient.addColorStop(1, '#4a5568');
        } else {
            gradient.addColorStop(0, '#4a5568');
            gradient.addColorStop(1, '#2d3748');
        }
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(x1, 20, x2 - x1, this.displayHeight - 40);
        
        this.ctx.strokeStyle = type === 'neg' ? '#63b3ed' : '#fc8181';
        this.ctx.lineWidth = 3;
        this.ctx.strokeRect(x1, 20, x2 - x1, this.displayHeight - 40);
        
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = 'bold 20px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(type === 'neg' ? '−' : '+', (x1 + x2) / 2, this.displayHeight / 2 + 7);
    }
    
    drawElectrolyte(side, x1, x2) {
        const electro = this.electrolyte[side];
        const gradient = this.ctx.createLinearGradient(x1, 0, x2, 0);
        
        if (side === 'neg') {
            gradient.addColorStop(0, `rgba(139, 92, 246, ${0.2 + electro.V2 * 0.3})`);
            gradient.addColorStop(0.5, `rgba(59, 130, 246, ${0.2 + electro.V3 * 0.3})`);
            gradient.addColorStop(1, `rgba(59, 130, 246, ${0.15 + electro.V3 * 0.2})`);
        } else {
            gradient.addColorStop(0, `rgba(16, 185, 129, ${0.15 + electro.V4 * 0.2})`);
            gradient.addColorStop(0.5, `rgba(245, 158, 11, ${0.2 + electro.V5 * 0.3})`);
            gradient.addColorStop(1, `rgba(245, 158, 11, ${0.2 + electro.V5 * 0.3})`);
        }
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(x1, 25, x2 - x1, this.displayHeight - 50);
        
        this.drawValenceBars(side, x1, x2);
    }
    
    drawValenceBars(side, x1, x2) {
        const electro = this.electrolyte[side];
        const barWidth = 8;
        const barX = side === 'neg' ? x1 + 10 : x2 - 10 - barWidth;
        const totalHeight = this.displayHeight - 70;
        
        let yOffset = 35;
        
        for (let v = 2; v <= 5; v++) {
            const height = electro[`V${v}`] * totalHeight;
            this.ctx.fillStyle = this.getIonColor(v);
            this.ctx.globalAlpha = 0.6;
            this.ctx.fillRect(barX, yOffset, barWidth, height);
            yOffset += height;
        }
        
        this.ctx.globalAlpha = 1;
    }
    
    drawMembrane() {
        const membraneWidth = 10;
        const gradient = this.ctx.createLinearGradient(
            this.membraneX - membraneWidth / 2, 0,
            this.membraneX + membraneWidth / 2, 0
        );
        gradient.addColorStop(0, 'rgba(255, 107, 107, 0.8)');
        gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.9)');
        gradient.addColorStop(1, 'rgba(78, 205, 196, 0.8)');
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(
            this.membraneX - membraneWidth / 2,
            20,
            membraneWidth,
            this.displayHeight - 40
        );
        
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        this.ctx.lineWidth = 1;
        for (let y = 30; y < this.displayHeight - 30; y += 15) {
            this.ctx.beginPath();
            this.ctx.moveTo(this.membraneX - membraneWidth / 2, y);
            this.ctx.lineTo(this.membraneX + membraneWidth / 2, y);
            this.ctx.stroke();
        }
        
        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = '12px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('离子交换膜', this.membraneX, 15);
    }
    
    drawIons(ions) {
        ions.forEach(ion => {
            this.ctx.beginPath();
            this.ctx.arc(ion.x, ion.y, ion.radius, 0, Math.PI * 2);
            this.ctx.fillStyle = this.getIonColor(ion.valence);
            this.ctx.globalAlpha = ion.opacity;
            this.ctx.fill();
            
            this.ctx.shadowColor = this.getIonColor(ion.valence);
            this.ctx.shadowBlur = 10;
            this.ctx.fill();
            this.ctx.shadowBlur = 0;
            
            this.ctx.globalAlpha = 1;
            
            this.ctx.fillStyle = '#ffffff';
            this.ctx.font = 'bold 10px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(`V${ion.valence}`, ion.x, ion.y);
        });
    }
    
    drawCrossingIons() {
        this.ions.crossing.forEach(ion => {
            const alpha = 0.5 + Math.sin(ion.progress * Math.PI) * 0.5;
            
            this.ctx.beginPath();
            this.ctx.arc(ion.x, ion.y, ion.radius + 2, 0, Math.PI * 2);
            this.ctx.fillStyle = this.getIonColor(ion.valence);
            this.ctx.globalAlpha = alpha * 0.3;
            this.ctx.fill();
            
            this.ctx.beginPath();
            this.ctx.arc(ion.x, ion.y, ion.radius, 0, Math.PI * 2);
            this.ctx.globalAlpha = alpha;
            this.ctx.fill();
            
            this.ctx.shadowColor = this.getIonColor(ion.valence);
            this.ctx.shadowBlur = 15;
            this.ctx.fill();
            this.ctx.shadowBlur = 0;
            
            this.ctx.globalAlpha = 1;
            
            this.ctx.fillStyle = '#ffffff';
            this.ctx.font = 'bold 10px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText(`V${ion.valence}`, ion.x, ion.y);
        });
    }
    
    drawLabels() {
        this.ctx.fillStyle = '#a0aec0';
        this.ctx.font = '14px Arial';
        this.ctx.textAlign = 'center';
        
        this.ctx.fillText('负极电解液', this.membraneX / 2, this.displayHeight - 5);
        this.ctx.fillText('正极电解液', (this.displayWidth + this.membraneX) / 2, this.displayHeight - 5);
        
        this.ctx.font = '12px Arial';
        this.ctx.fillStyle = '#68d391';
        this.ctx.fillText(
            `V⁵⁺: ${(this.electrolyte.pos.V5 * 100).toFixed(1)}% | V⁴⁺: ${(this.electrolyte.pos.V4 * 100).toFixed(1)}%`,
            (this.displayWidth + this.membraneX) / 2,
            40
        );
        
        this.ctx.fillStyle = '#b794f4';
        this.ctx.fillText(
            `V²⁺: ${(this.electrolyte.neg.V2 * 100).toFixed(1)}% | V³⁺: ${(this.electrolyte.neg.V3 * 100).toFixed(1)}%`,
            this.membraneX / 2,
            40
        );
    }
    
    updateDisplay() {
        if (this.isRunning) {
            this.elapsedTime = Date.now() - this.startTime;
        }
        
        document.getElementById('runTime').textContent = (this.elapsedTime / 1000).toFixed(1) + ' s';
        
        const crossEl = document.getElementById('crossContam');
        crossEl.textContent = this.crossContamination.toFixed(2) + ' %';
        crossEl.className = 'status-value' + (this.crossContamination > 10 ? ' danger' : this.crossContamination > 5 ? ' warning' : '');
        
        const fadeEl = document.getElementById('capacityFade');
        fadeEl.textContent = this.capacityFade.toFixed(2) + ' %';
        fadeEl.className = 'status-value' + (this.capacityFade > 15 ? ' danger' : this.capacityFade > 8 ? ' warning' : '');
        
        const effEl = document.getElementById('energyEff');
        effEl.textContent = this.energyEfficiency.toFixed(1) + ' %';
        effEl.className = 'status-value' + (this.energyEfficiency < 80 ? ' danger' : this.energyEfficiency < 90 ? ' warning' : '');
        
        const polarEl = document.getElementById('concPolar');
        polarEl.textContent = this.membranePolarizationFactor.toFixed(2) + 'x';
        polarEl.className = 'status-value' + (this.membranePolarizationFactor > 2.0 ? ' danger' : this.membranePolarizationFactor > 1.5 ? ' warning' : '');
        
        const layerEl = document.getElementById('boundaryLayer');
        layerEl.textContent = this.boundaryLayer.toFixed(2);
        layerEl.className = 'status-value' + (this.boundaryLayer < 0.6 ? ' warning' : '');
    }
    
    updateStatus(text, color) {
        const el = document.getElementById('simStatus');
        el.textContent = text;
        el.style.color = color;
    }
    
    async loadHistory() {
        try {
            const response = await fetch('/api/runs');
            const runs = await response.json();
            
            const listEl = document.getElementById('historyList');
            listEl.innerHTML = '';
            
            if (runs.length === 0) {
                listEl.innerHTML = '<div style="color: #718096; text-align: center;">暂无历史记录</div>';
                return;
            }
            
            runs.forEach(run => {
                const item = document.createElement('div');
                item.className = 'history-item';
                item.innerHTML = `
                    <div><strong>Run #${run.id}</strong></div>
                    <div style="font-size: 11px; color: #a0aec0;">
                        开始: ${new Date(run.start_time).toLocaleString()}<br>
                        初始电流: ${run.initial_current_density} mA/cm² | 压差: ${run.initial_pressure_diff} kPa
                    </div>
                `;
                item.addEventListener('click', () => this.loadRunDetails(run.id));
                listEl.appendChild(item);
            });
        } catch (e) {
            document.getElementById('historyList').innerHTML = 
                '<div style="color: #fc8181; text-align: center;">无法加载历史记录</div>';
        }
    }
    
    async loadRunDetails(runId) {
        try {
            const [snapshotsRes, paramsRes] = await Promise.all([
                fetch(`/api/runs/${runId}/snapshots`),
                fetch(`/api/runs/${runId}/parameters`)
            ]);
            
            const snapshots = await snapshotsRes.json();
            const params = await paramsRes.json();
            
            if (snapshots.length > 0) {
                const first = snapshots[0];
                const last = snapshots[snapshots.length - 1];
                
                const detailText = 
`╔══════════════════════════════════════════╗
║       模拟 #${runId} 电解液组成详情         ║
╠══════════════════════════════════════════╣
║ 快照数量: ${snapshots.length.toString().padEnd(28)}║
╠═══════════════ 正极电解液 ═══════════════╣
║  初始状态        │      最终状态         ║
╠══════════════════════════════════════════╣
║  V²⁺: ${(first.pos_v2 * 100).toFixed(2).padStart(6)}%     │  ${(last.pos_v2 * 100).toFixed(2).padStart(6)}%  Δ${((last.pos_v2 - first.pos_v2) * 100).toFixed(2).padStart(+7)}% ║
║  V³⁺: ${(first.pos_v3 * 100).toFixed(2).padStart(6)}%     │  ${(last.pos_v3 * 100).toFixed(2).padStart(6)}%  Δ${((last.pos_v3 - first.pos_v3) * 100).toFixed(2).padStart(+7)}% ║
║  V⁴⁺: ${(first.pos_v4 * 100).toFixed(2).padStart(6)}%     │  ${(last.pos_v4 * 100).toFixed(2).padStart(6)}%  Δ${((last.pos_v4 - first.pos_v4) * 100).toFixed(2).padStart(+7)}% ║
║  V⁵⁺: ${(first.pos_v5 * 100).toFixed(2).padStart(6)}%     │  ${(last.pos_v5 * 100).toFixed(2).padStart(6)}%  Δ${((last.pos_v5 - first.pos_v5) * 100).toFixed(2).padStart(+7)}% ║
╠═══════════════ 负极电解液 ═══════════════╣
║  V²⁺: ${(first.neg_v2 * 100).toFixed(2).padStart(6)}%     │  ${(last.neg_v2 * 100).toFixed(2).padStart(6)}%  Δ${((last.neg_v2 - first.neg_v2) * 100).toFixed(2).padStart(+7)}% ║
║  V³⁺: ${(first.neg_v3 * 100).toFixed(2).padStart(6)}%     │  ${(last.neg_v3 * 100).toFixed(2).padStart(6)}%  Δ${((last.neg_v3 - first.neg_v3) * 100).toFixed(2).padStart(+7)}% ║
║  V⁴⁺: ${(first.neg_v4 * 100).toFixed(2).padStart(6)}%     │  ${(last.neg_v4 * 100).toFixed(2).padStart(6)}%  Δ${((last.neg_v4 - first.neg_v4) * 100).toFixed(2).padStart(+7)}% ║
║  V⁵⁺: ${(first.neg_v5 * 100).toFixed(2).padStart(6)}%     │  ${(last.neg_v5 * 100).toFixed(2).padStart(6)}%  Δ${((last.neg_v5 - first.neg_v5) * 100).toFixed(2).padStart(+7)}% ║
╠═══════════════ 性能指标 ═════════════════╣
║  容量衰减: ${last.capacity_fade.toFixed(2).padStart(23)}% ║
║  交叉污染: ${last.cross_contamination.toFixed(2).padStart(23)}% ║
╚══════════════════════════════════════════╝`;
                
                alert(detailText);
            }
        } catch (e) {
            console.error('加载详情失败:', e);
        }
    }
    
    animate() {
        const now = performance.now();
        const deltaTime = Math.min(now - (this.lastFrameTime || now), 50);
        this.lastFrameTime = now;
        
        this.updateSimulation(deltaTime);
        this.updateIons(deltaTime);
        this.draw();
        this.drawMembraneProfile();
        this.updateDisplay();
        
        requestAnimationFrame(() => this.animate());
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new FlowBatterySimulation();
});
