import { Entity } from '../game/Entity.js';
import { PositionComponent, HealthComponent, StatsComponent, EnemyComponent } from '../game/Components.js';

/**
 * Enemy data for random encounters
 */
export interface EnemyData {
    id: string;
    name: string;
    health: number;
    attack: number;
    defense: number;
    speed: number;
    color: [number, number, number];
    weight: number; // For weighted random selection
}

/**
 * Enemy database with all enemy types
 */
export class EnemyDatabase {
    private static enemies: Map<string, EnemyData> = new Map();

    static initialize(): void {
        this.enemies.set('slime', {
            id: 'slime',
            name: 'Slime',
            health: 30,
            attack: 8,
            defense: 3,
            speed: 5,
            color: [0.2, 0.8, 0.4],
            weight: 60
        });

        this.enemies.set('goblin', {
            id: 'goblin',
            name: 'Goblin',
            health: 45,
            attack: 12,
            defense: 6,
            speed: 10,
            color: [0.3, 0.6, 0.3],
            weight: 25
        });

        this.enemies.set('skeleton', {
            id: 'skeleton',
            name: 'Skeleton',
            health: 50,
            attack: 14,
            defense: 5,
            speed: 8,
            color: [0.9, 0.9, 0.8],
            weight: 10
        });

        this.enemies.set('dragon', {
            id: 'dragon',
            name: 'Dragon',
            health: 80,
            attack: 20,
            defense: 12,
            speed: 15,
            color: [0.8, 0.2, 0.2],
            weight: 5
        });
    }

    static get(id: string): EnemyData | undefined {
        return this.enemies.get(id);
    }

    static getAll(): EnemyData[] {
        return Array.from(this.enemies.values());
    }
}

/**
 * Enemy instance
 */
export class Enemy {
    entity: Entity;
    private data: EnemyData;
    private health: HealthComponent;
    private stats: StatsComponent;
    private enemyComp: EnemyComponent;

    constructor(data: EnemyData) {
        this.data = data;
        this.entity = new Entity();

        // Add components
        const position = new PositionComponent();
        this.entity.addComponent(position, 'Position');

        this.health = new HealthComponent();
        this.health.maxHealth = data.health;
        this.health.currentHealth = data.health;
        this.entity.addComponent(this.health, 'Health');

        this.stats = new StatsComponent();
        this.stats.attack = data.attack;
        this.stats.defense = data.defense;
        this.stats.speed = data.speed;
        this.entity.addComponent(this.stats, 'Stats');

        this.enemyComp = new EnemyComponent();
        this.enemyComp.name = data.name;
        this.entity.addComponent(this.enemyComp, 'Enemy');

        this.entity.addTag('enemy');
    }

    getName(): string {
        return this.data.name;
    }

    getHealth(): HealthComponent {
        return this.health;
    }

    getStats(): StatsComponent {
        return this.stats;
    }

    getColor(): [number, number, number] {
        return this.data.color;
    }

    isDefending(): boolean {
        return this.enemyComp.isDefending;
    }

    setDefending(value: boolean): void {
        this.enemyComp.isDefending = value;
    }
}

/**
 * Interface for enemy selection in encounters
 */
export interface EnemyChance {
    enemyId: string;
    weight: number;
}

/**
 * Generate weighted random enemy
 */
export function generateRandomEnemy(enemyChances: EnemyChance[]): Enemy | null {
    if (enemyChances.length === 0) return null;

    const totalWeight = enemyChances.reduce((sum, e) => sum + e.weight, 0);
    let randomWeight = Math.random() * totalWeight;

    for (const chance of enemyChances) {
        randomWeight -= chance.weight;
        if (randomWeight <= 0) {
            const data = EnemyDatabase.get(chance.enemyId);
            if (data) {
                return new Enemy(data);
            }
        }
    }

    // Fallback to first enemy
    const data = EnemyDatabase.get(enemyChances[0].enemyId);
    return data ? new Enemy(data) : null;
}
