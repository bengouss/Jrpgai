/**
 * Component classes for Entity-Component-System pattern
 */

// Position component
export class PositionComponent {
    x: number = 0;
    y: number = 0;
    z: number = 0;
}

// Velocity component
export class VelocityComponent {
    x: number = 0;
    y: number = 0;
    z: number = 0;
}

// Health component
export class HealthComponent {
    maxHealth: number = 100;
    currentHealth: number = 100;

    isAlive(): boolean {
        return this.currentHealth > 0;
    }

    takeDamage(amount: number): number {
        this.currentHealth = Math.max(0, this.currentHealth - amount);
        return amount;
    }

    heal(amount: number): void {
        this.currentHealth = Math.min(this.maxHealth, this.currentHealth + amount);
    }

    getHealthPercent(): number {
        return this.currentHealth / this.maxHealth;
    }
}

// Stats component for combat
export class StatsComponent {
    attack: number = 10;
    defense: number = 5;
    speed: number = 10;
}

// Sprite component for rendering
export class SpriteComponent {
    width: number = 1;
    height: number = 1;
    color: [number, number, number, number] = [1, 1, 1, 1];
}

// Player component
export class PlayerComponent {
    isDefending: boolean = false;
}

// Enemy component
export class EnemyComponent {
    name: string = "Enemy";
    isDefending: boolean = false;
}

// Encounter zone component
export class EncounterZoneComponent {
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    encounterRate: number;

    constructor(
        bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
        encounterRate: number
    ) {
        this.bounds = bounds;
        this.encounterRate = encounterRate;
    }

    contains(x: number, z: number): boolean {
        return x >= this.bounds.minX &&
               x <= this.bounds.maxX &&
               z >= this.bounds.minZ &&
               z <= this.bounds.maxZ;
    }
}

// Grass component for encounter zones
export class GrassComponent {
    density: number = 1.0;
}
