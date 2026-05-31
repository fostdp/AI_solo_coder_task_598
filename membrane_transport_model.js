class MembraneTransportModel {
    constructor(config = {}) {
        this.config = {
            membraneThickness: config.membraneThickness || 50e-6,
            nodeCount: config.nodeCount || 10,
            temperature: config.temperature || 298.15,
            faraday: 96485.332,
            gasConstant: 8.314,
            membranePermittivity: config.membranePermittivity || 1e-12,
            ...config
        };

        this.valences = [2, 3, 4, 5];
        this.ionProperties = {
            2: { name: 'V²⁺', charge: 2, D: config.D_V2 || 2.4e-10, mobility: 3.5e-8 },
            3: { name: 'V³⁺', charge: 3, D: config.D_V3 || 1.8e-10, mobility: 2.6e-8 },
            4: { name: 'VO²⁺', charge: 2, D: config.D_V4 || 2.0e-10, mobility: 2.9e-8 },
            5: { name: 'VO₂⁺', charge: 1, D: config.D_V5 || 2.8e-10, mobility: 4.1e-8 }
        };

        this.electroosmoticCoeff = config.electroosmoticCoeff || 0.015;
        this.hydraulicPermeability = config.hydraulicPermeability || 1e-18;
        this.membraneArea = config.membraneArea || 0.01;

        this.nodes = this.config.nodeCount;
        this.dx = this.config.membraneThickness / (this.nodes - 1);

        this.concentrationProfile = {};
        this.velocity = 0;
        this.electricField = 0;
        this.currentDensity = 0;
        this.pressureDrop = 0;

        this.boundaryConditions = {
            pos: { V2: 0.02, V3: 0.03, V4: 0.45, V5: 0.50 },
            neg: { V2: 0.50, V3: 0.45, V4: 0.03, V5: 0.02 }
        };

        this.sideReactionRates = { 2: 0, 3: 0, 4: 0, 5: 0 };

        this.initMembrane();
    }

    initMembrane() {
        this.valences.forEach(v => {
            this.concentrationProfile[v] = new Array(this.nodes).fill(0);
        });
        this.updateBoundaryProfiles();
    }

    updateBoundaryConditions(posElectrolyte, negElectrolyte) {
        if (posElectrolyte) {
            this.boundaryConditions.pos = { ...posElectrolyte };
        }
        if (negElectrolyte) {
            this.boundaryConditions.neg = { ...negElectrolyte };
        }
        this.updateBoundaryProfiles();
    }

    updateBoundaryProfiles() {
        this.valences.forEach(v => {
            const posConc = this.boundaryConditions.pos[`V${v}`];
            const negConc = this.boundaryConditions.neg[`V${v}`];
            
            for (let i = 0; i < this.nodes; i++) {
                const ratio = i / (this.nodes - 1);
                this.concentrationProfile[v][i] = negConc * (1 - ratio) + posConc * ratio;
            }
        });
    }

    calculateConvectiveVelocity(pressureDiff, currentDensity) {
        const pressureTerm = this.hydraulicPermeability * pressureDiff / this.config.membraneThickness;
        const electroosmoticTerm = this.electroosmoticCoeff * currentDensity / 
                               (this.config.faraday * this.config.membranePermittivity);
        return pressureTerm + electroosmoticTerm;
    }

    calculateElectricField(currentDensity) {
        let totalConductivity = 0;
        this.valences.forEach(v => {
            const prop = this.ionProperties[v];
            const avgConc = this.concentrationProfile[v][Math.floor(this.nodes / 2)];
            totalConductivity += prop.charge * prop.mobility * avgConc;
        });
        totalConductivity *= this.config.faraday;
        return currentDensity / Math.max(totalConductivity, 1e-6);
    }

    calculateNernstPlanckFlux(v, concentration, dCdx, electricField) {
        const prop = this.ionProperties[v];
        const D = prop.D;
        const z = prop.charge;

        const diffusionFlux = -D * dCdx;
        const migrationFlux = -z * this.config.faraday * D / (this.config.gasConstant * this.config.temperature) * 
                            concentration * electricField;
        const convectionFlux = this.velocity * concentration;

        return {
            total: diffusionFlux + migrationFlux + convectionFlux,
            diffusion: diffusionFlux,
            migration: migrationFlux,
            convection: convectionFlux
        };
    }

    solveTransport(dt) {
        this.velocity = this.calculateConvectiveVelocity(this.pressureDrop, this.currentDensity);
        this.electricField = this.calculateElectricField(this.currentDensity);

        const newProfiles = {};
        this.valences.forEach(v => {
            newProfiles[v] = [...this.concentrationProfile[v]];
        });

        const subIterations = 3;
        const subDt = dt / subIterations;
        const timeScale = 1e-5;

        for (let iter = 0; iter < subIterations; iter++) {
            this.valences.forEach(v => {
                const prop = this.ionProperties[v];
                for (let i = 1; i < this.nodes - 1; i++) {
                    const dCdx_right = (this.concentrationProfile[v][i + 1] - this.concentrationProfile[v][i]) / this.dx;
                    const dCdx_left = (this.concentrationProfile[v][i] - this.concentrationProfile[v][i - 1]) / this.dx;
                    const d2Cdx2 = (dCdx_right - dCdx_left) / this.dx;

                    const conc = this.concentrationProfile[v][i];
                    const dCdx = (dCdx_right + dCdx_left) / 2;

                    const diffusionTerm = prop.D * d2Cdx2 * timeScale;
                    const migrationTerm = -prop.charge * this.config.faraday * prop.D / 
                                         (this.config.gasConstant * this.config.temperature) *
                                         conc * this.electricField * timeScale;
                    const convectionTerm = -this.velocity * dCdx * timeScale;

                    const dCdt = diffusionTerm + migrationTerm + convectionTerm;
                    
                    const maxChange = conc * 0.01;
                    const change = Math.max(-maxChange, Math.min(maxChange, dCdt * subDt));
                    newProfiles[v][i] = this.concentrationProfile[v][i] + change;
                    newProfiles[v][i] = Math.max(0.001, Math.min(0.999, newProfiles[v][i]));
                }
            });

            this.valences.forEach(v => {
                for (let i = 1; i < this.nodes - 1; i++) {
                    this.concentrationProfile[v][i] = newProfiles[v][i];
                }
            });
        }

        this.applyBoundaryConditions();
        return this.calculateCrossFluxes();
    }

    applyBoundaryConditions() {
        this.valences.forEach(v => {
            this.concentrationProfile[v][0] = this.boundaryConditions.neg[`V${v}`];
            this.concentrationProfile[v][this.nodes - 1] = this.boundaryConditions.pos[`V${v}`];
        });
    }

    calculateConcentrationPolarization(currentDensity, bulkConc) {
        const limitingCurrent = this.calculateLimitingCurrent(bulkConc);
        const ratio = Math.min(currentDensity / limitingCurrent, 0.9);
        const surfaceConc = bulkConc * (1 - ratio * 0.8);
        return {
            surfaceConcentration: surfaceConc,
            polarizationFactor: bulkConc / surfaceConc,
            boundaryLayerThickness: this.calculateBoundaryLayerThickness(currentDensity)
        };
    }

    calculateLimitingCurrent(bulkConcentration) {
        const avgD = 5e-10;
        const boundaryLayer = 10e-6;
        return (this.config.faraday * avgD * bulkConcentration * 1000 / boundaryLayer) / 10000 * 100;
    }

    calculateBoundaryLayerThickness(currentDensity) {
        const baseThickness = 100e-6;
        const shearFactor = Math.pow(currentDensity / 100, 0.5);
        return baseThickness / (1 + shearFactor);
    }

    calculateCrossFluxes() {
        const fluxes = {};
        this.valences.forEach(v => {
            const dCdx = (this.concentrationProfile[v][this.nodes - 1] - this.concentrationProfile[v][0]) / 
                         this.config.membraneThickness;
            const avgConc = this.concentrationProfile[v][Math.floor(this.nodes / 2)];
            const flux = this.calculateNernstPlanckFlux(v, avgConc, dCdx, this.electricField);
            fluxes[v] = flux;
        });
        return fluxes;
    }

    getFluxAcrossMembrane(side = 'both') {
        const fluxes = this.calculateCrossFluxes();
        const result = { posToNeg: {}, negToPos: {} };

        this.valences.forEach(v => {
            const flux = fluxes[v].total;
            if (flux > 0) {
                result.negToPos[v] = flux;
                result.posToNeg[v] = 0;
            } else {
                result.posToNeg[v] = -flux;
                result.negToPos[v] = 0;
            }
        });

        if (side === 'posToNeg') return result.posToNeg;
        if (side === 'negToPos') return result.negToPos;
        return result;
    }

    updateSideReactions(currentDensity, operatingVoltage) {
        const currentEffect = currentDensity / 100;
        const voltageFactor = 1 + Math.max(0, (operatingVoltage - 1.4) * 2);

        this.sideReactionRates[2] = -currentEffect * voltageFactor * 1e-6;
        this.sideReactionRates[3] = currentEffect * voltageFactor * 0.8e-6;
        this.sideReactionRates[4] = currentEffect * voltageFactor * 0.8e-6;
        this.sideReactionRates[5] = -currentEffect * voltageFactor * 1e-6;

        return this.sideReactionRates;
    }

    getMembraneProfileSummary() {
        const summary = {
            nodes: this.nodes,
            thickness: this.config.membraneThickness,
            velocity: this.velocity,
            electricField: this.electricField,
            profiles: {}
        };

        this.valences.forEach(v => {
            summary.profiles[v] = {
                inlet: this.concentrationProfile[v][0],
                center: this.concentrationProfile[v][Math.floor(this.nodes / 2)],
                outlet: this.concentrationProfile[v][this.nodes - 1],
                gradient: (this.concentrationProfile[v][this.nodes - 1] - this.concentrationProfile[v][0])
            };
        });

        return summary;
    }

    calculateCapacityFadeFromFluxes(fluxes, dt) {
        let totalCrossover = 0;
        this.valences.forEach(v => {
            if (v <= 3) {
                totalCrossover += fluxes.posToNeg[v] || 0;
            } else {
                totalCrossover += fluxes.negToPos[v] || 0;
            }
        });

        const selfDischargeRate = totalCrossover * this.config.faraday * this.membraneArea;
        return selfDischargeRate * dt / 3600;
    }

    getIonProperties() {
        return { ...this.ionProperties };
    }

    visualizeConcentrationProfile() {
        const result = { positions: [], concentrations: {} };
        
        for (let i = 0; i < this.nodes; i++) {
            result.positions.push(i * this.dx * 1e6);
        }
        
        this.valences.forEach(v => {
            result.concentrations[v] = [...this.concentrationProfile[v]];
        });
        
        return result;
    }
}

class UnifiedMembraneModel {
    constructor(options = {}) {
        this.membrane = new MembraneTransportModel(options);
        
        this.operatingConditions = {
            currentDensity: 50,
            pressureDiff: 10,
            cellVoltage: 1.35
        };

        this.electrolyte = {
            pos: { V2: 0.02, V3: 0.03, V4: 0.45, V5: 0.50 },
            neg: { V2: 0.50, V3: 0.45, V4: 0.03, V5: 0.02 }
        };

        this.performance = {
            capacityFade: 0,
            crossContamination: 0,
            energyEfficiency: 100,
            totalCrossover: 0
        };

        this.history = [];
    }

    setOperatingConditions(currentDensity, pressureDiff, cellVoltage = 1.35) {
        this.operatingConditions.currentDensity = currentDensity;
        this.operatingConditions.pressureDiff = pressureDiff;
        this.operatingConditions.cellVoltage = cellVoltage;
    }

    step(dt) {
        const currentDensity = this.operatingConditions.currentDensity;
        const pressureDiff = this.operatingConditions.pressureDiff;

        this.membrane.updateBoundaryConditions(this.electrolyte.pos, this.electrolyte.neg);
        this.membrane.currentDensity = currentDensity;
        this.membrane.pressureDrop = pressureDiff;

        this.membrane.solveTransport(dt);
        const crossFluxes = this.membrane.getFluxAcrossMembrane();

        const sideReactions = this.membrane.updateSideReactions(
            currentDensity, 
            this.operatingConditions.cellVoltage
        );

        this.updateElectrolyteComposition(crossFluxes, sideReactions, dt);
        this.updatePerformanceMetrics(crossFluxes, dt);
        this.recordHistory();

        return {
            fluxes: crossFluxes,
            sideReactions: sideReactions,
            electrolyte: JSON.parse(JSON.stringify(this.electrolyte)),
            performance: { ...this.performance },
            membraneProfile: this.membrane.getMembraneProfileSummary()
        };
    }

    updateElectrolyteComposition(fluxes, sideReactions, dt) {
        const volumeFactor = dt / 10000;
        const posToNeg = fluxes.posToNeg || {};
        const negToPos = fluxes.negToPos || {};

        this.membrane.valences.forEach(v => {
            const posLoss = (posToNeg[v] || 0) * volumeFactor;
            const negGain = posLoss;
            const negLoss = (negToPos[v] || 0) * volumeFactor;
            const posGain = negLoss;

            this.electrolyte.pos[`V${v}`] -= posLoss;
            this.electrolyte.neg[`V${v}`] += negGain;
            this.electrolyte.neg[`V${v}`] -= negLoss;
            this.electrolyte.pos[`V${v}`] += posGain;

            this.electrolyte.pos[`V${v}`] += sideReactions[v] * dt * 0.1;
            this.electrolyte.neg[`V${v}`] -= sideReactions[v] * dt * 0.1;
        });

        this.normalizeConcentrations();
    }

    normalizeConcentrations() {
        const posTotal = this.electrolyte.pos.V2 + this.electrolyte.pos.V3 + 
                        this.electrolyte.pos.V4 + this.electrolyte.pos.V5;
        const negTotal = this.electrolyte.neg.V2 + this.electrolyte.neg.V3 + 
                        this.electrolyte.neg.V4 + this.electrolyte.neg.V5;

        this.membrane.valences.forEach(v => {
            this.electrolyte.pos[`V${v}`] /= posTotal;
            this.electrolyte.neg[`V${v}`] /= negTotal;
        });
    }

    updatePerformanceMetrics(fluxes, dt) {
        let crossoverRate = 0;
        this.membrane.valences.forEach(v => {
            crossoverRate += Math.abs(fluxes.posToNeg[v] || 0);
            crossoverRate += Math.abs(fluxes.negToPos[v] || 0);
        });

        this.performance.totalCrossover += crossoverRate * dt;
        this.performance.crossContamination = Math.min(100, this.performance.totalCrossover * 10000);

        const fadeRate = this.performance.crossContamination * 0.0001;
        this.performance.capacityFade += fadeRate * dt;
        this.performance.capacityFade = Math.min(50, this.performance.capacityFade);

        const polarFactor = 100 - this.performance.capacityFade * 0.8 - 
                       this.performance.crossContamination * 0.3;
        this.performance.energyEfficiency = Math.max(60, polarFactor);
    }

    recordHistory() {
        this.history.push({
            timestamp: Date.now(),
            electrolyte: JSON.parse(JSON.stringify(this.electrolyte)),
            performance: { ...this.performance }
        });
    }

    reset() {
        this.electrolyte = {
            pos: { V2: 0.02, V3: 0.03, V4: 0.45, V5: 0.50 },
            neg: { V2: 0.50, V3: 0.45, V4: 0.03, V5: 0.02 }
        };
        this.performance = {
            capacityFade: 0,
            crossContamination: 0,
            energyEfficiency: 100,
            totalCrossover: 0
        };
        this.history = [];
        this.membrane.initMembrane();
    }

    getConcentrationProfile() {
        return this.membrane.visualizeConcentrationProfile();
    }

    getDiagnosticData() {
        return {
            ionProperties: this.membrane.getIonProperties(),
            membraneSummary: this.membrane.getMembraneProfileSummary(),
            polarization: {
                at50mA: this.membrane.calculateConcentrationPolarization(50, 1.0),
                at100mA: this.membrane.calculateConcentrationPolarization(100, 1.0),
                at200mA: this.membrane.calculateConcentrationPolarization(200, 1.0)
            }
        };
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        MembraneTransportModel,
        UnifiedMembraneModel
    };
}
