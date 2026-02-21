import { Entity } from './Entity.js';
import type { PositionComponent } from './Components.js';

/**
 * World class managing entities
 */
export class World {
    private entities: Map<number, Entity> = new Map();
    private entitiesByTag: Map<string, Entity[]> = new Map();

    addEntity(entity: Entity): void {
        this.entities.set(entity.id, entity);

        // Index by tags
        for (const tag of entity.getTags()) {
            if (!this.entitiesByTag.has(tag)) {
                this.entitiesByTag.set(tag, []);
            }
            this.entitiesByTag.get(tag)!.push(entity);
        }
    }

    removeEntity(entity: Entity): void {
        this.entities.delete(entity.id);

        // Remove from tag index
        for (const tag of entity.getTags()) {
            const entities = this.entitiesByTag.get(tag);
            if (entities) {
                const index = entities.indexOf(entity);
                if (index > -1) {
                    entities.splice(index, 1);
                }
            }
        }
    }

    getEntity(id: number): Entity | undefined {
        return this.entities.get(id);
    }

    getEntities(): Entity[] {
        return Array.from(this.entities.values());
    }

    getEntitiesWithTag(tag: string): Entity[] {
        return this.entitiesByTag.get(tag) || [];
    }

    getEntitiesWithComponent(componentKey: string): Entity[] {
        const result: Entity[] = [];
        for (const entity of this.entities.values()) {
            if (entity.hasComponent(componentKey)) {
                result.push(entity);
            }
        }
        return result;
    }

    update(deltaTime: number): void {
        // Base world update - can be extended
    }

    clear(): void {
        this.entities.clear();
        this.entitiesByTag.clear();
    }
}
