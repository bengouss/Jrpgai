import type { Player } from '../player/Player.js';
import { EnemyDatabase, generateRandomEnemy, type EnemyChance } from '../enemy/Enemy.js';

/**
 * Encounter zone data
 */
export interface EncounterZone {
    id: string;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    encounterRate: number;
    possibleEnemies: EnemyChance[];
}

/**
 * Encounter data
 */
export interface Encounter {
    enemies: any[];
}

/**
 * Random encounter system
 */
export class RandomEncounterSystem {
    private zones: EncounterZone[] = [];
    private stepsSinceLastEncounter: number = 0;
    private minStepsBetweenEncounters: number = 10;

    addZone(zone: EncounterZone): void {
        this.zones.push(zone);
    }

    /**
     * Check if an encounter should trigger at the given position
     */
    onPlayerMove(player: Player): Encounter | null {
        const playerPos = player.getPosition();
        const zone = this.getEncounterZone(playerPos.x, playerPos.z);

        if (!zone) return null;

        this.stepsSinceLastEncounter++;

        // Check minimum steps requirement
        if (this.stepsSinceLastEncounter < this.minStepsBetweenEncounters) {
            return null;
        }

        // Roll for encounter
        const roll = Math.random();
        if (roll < zone.encounterRate) {
            this.stepsSinceLastEncounter = 0;
            return this.generateEncounter(zone);
        }

        return null;
    }

    private getEncounterZone(x: number, z: number): EncounterZone | null {
        for (const zone of this.zones) {
            if (x >= zone.bounds.minX && x <= zone.bounds.maxX &&
                z >= zone.bounds.minZ && z <= zone.bounds.maxZ) {
                return zone;
            }
        }
        return null;
    }

    private generateEncounter(zone: EncounterZone): Encounter {
        // Generate 1-2 enemies
        const enemyCount = Math.floor(Math.random() * 2) + 1;
        const enemies = [];

        for (let i = 0; i < enemyCount; i++) {
            const enemy = generateRandomEnemy(zone.possibleEnemies);
            if (enemy) {
                enemies.push(enemy);
            }
        }

        return { enemies };
    }

    resetSteps(): void {
        this.stepsSinceLastEncounter = 0;
    }
}

/**
 * Create default encounter zones
 */
export function createDefaultEncounterZones(): EncounterZone[] {
    return [
        {
            id: 'grassland',
            bounds: { minX: -40, maxX: 40, minZ: -40, maxZ: 40 },
            encounterRate: 0.15,
            possibleEnemies: [
                { enemyId: 'slime', weight: 60 },
                { enemyId: 'goblin', weight: 30 },
                { enemyId: 'skeleton', weight: 10 }
            ]
        },
        {
            id: 'danger_zone',
            bounds: { minX: -50, maxX: -40, minZ: -10, maxZ: 10 },
            encounterRate: 0.25,
            possibleEnemies: [
                { enemyId: 'goblin', weight: 40 },
                { enemyId: 'skeleton', weight: 40 },
                { enemyId: 'dragon', weight: 20 }
            ]
        }
    ];
}
