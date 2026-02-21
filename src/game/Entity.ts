/**
 * Entity class for ECS pattern
 */
export class Entity {
    private static nextId: number = 1;
    private _id: number;
    private components: Map<string, any> = new Map();
    private tags: Set<string> = new Set();

    constructor() {
        this._id = Entity.nextId++;
    }

    get id(): number {
        return this._id;
    }

    addComponent<T>(component: T, key?: string): void {
        const componentKey = key || component.constructor.name.replace('Component', '');
        this.components.set(componentKey, component);
    }

    getComponent<T>(key: string): T | undefined {
        return this.components.get(key);
    }

    hasComponent(key: string): boolean {
        return this.components.has(key);
    }

    removeComponent(key: string): void {
        this.components.delete(key);
    }

    addTag(tag: string): void {
        this.tags.add(tag);
    }

    hasTag(tag: string): boolean {
        return this.tags.has(tag);
    }

    removeTag(tag: string): void {
        this.tags.delete(tag);
    }

    getComponents(): Map<string, any> {
        return this.components;
    }

    getTags(): Set<string> {
        return this.tags;
    }
}

/**
 * Reset entity ID counter (useful for testing)
 */
export function resetEntityIds(): void {
    Entity['nextId'] = 1;
}
