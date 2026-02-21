import { Entity } from '../game/Entity.js';
import { PositionComponent, VelocityComponent, HealthComponent, StatsComponent, PlayerComponent } from '../game/Components.js';

/**
 * Player character
 */
export class Player {
    entity: Entity;
    private position: PositionComponent;
    private velocity: VelocityComponent;
    private health: HealthComponent;
    private stats: StatsComponent;
    private playerComp: PlayerComponent;

    constructor(x: number = 0, y: number = 0, z: number = 0) {
        this.entity = new Entity();

        // Add components
        this.position = new PositionComponent();
        this.position.x = x;
        this.position.y = y;
        this.position.z = z;
        this.entity.addComponent(this.position, 'Position');

        this.velocity = new VelocityComponent();
        this.entity.addComponent(this.velocity, 'Velocity');

        this.health = new HealthComponent();
        this.health.maxHealth = 100;
        this.health.currentHealth = 100;
        this.entity.addComponent(this.health, 'Health');

        this.stats = new StatsComponent();
        this.stats.attack = 15;
        this.stats.defense = 8;
        this.stats.speed = 12;
        this.entity.addComponent(this.stats, 'Stats');

        this.playerComp = new PlayerComponent();
        this.entity.addComponent(this.playerComp, 'Player');

        this.entity.addTag('player');
    }

    move(dx: number, dz: number): void {
        this.position.x += dx;
        this.position.z += dz;
    }

    setPosition(x: number, y: number, z: number): void {
        this.position.x = x;
        this.position.y = y;
        this.position.z = z;
    }

    getPosition(): { x: number; y: number; z: number } {
        return {
            x: this.position.x,
            y: this.position.y,
            z: this.position.z
        };
    }

    getHealth(): HealthComponent {
        return this.health;
    }

    getStats(): StatsComponent {
        return this.stats;
    }

    isDefending(): boolean {
        return this.playerComp.isDefending;
    }

    setDefending(value: boolean): void {
        this.playerComp.isDefending = value;
    }

    resetAfterCombat(): void {
        this.playerComp.isDefending = false;
    }
}
