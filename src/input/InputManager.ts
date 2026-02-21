/**
 * Input manager for keyboard and mouse input
 */
export class InputManager {
    private keys: Map<string, boolean> = new Map();
    private mouseButtons: Map<number, boolean> = new Map();

    constructor() {
        window.addEventListener("keydown", (e) => this.onKeyDown(e));
        window.addEventListener("keyup", (e) => this.onKeyUp(e));
        window.addEventListener("mousedown", (e) => this.onMouseDown(e));
        window.addEventListener("mouseup", (e) => this.onMouseUp(e));
    }

    private onKeyDown(event: KeyboardEvent): void {
        this.keys.set(event.key.toLowerCase(), true);
    }

    private onKeyUp(event: KeyboardEvent): void {
        this.keys.set(event.key.toLowerCase(), false);
    }

    private onMouseDown(event: MouseEvent): void {
        this.mouseButtons.set(event.button, true);
    }

    private onMouseUp(event: MouseEvent): void {
        this.mouseButtons.set(event.button, false);
    }

    isPressed(key: string): boolean {
        return this.keys.get(key.toLowerCase()) ?? false;
    }

    isMouseButtonPressed(button: number): boolean {
        return this.mouseButtons.get(button) ?? false;
    }

    getMovementVector(): { x: number; z: number } {
        const vector = { x: 0, z: 0 };
        if (this.isPressed("w") || this.isPressed("arrowup")) vector.z -= 1;
        if (this.isPressed("s") || this.isPressed("arrowdown")) vector.z += 1;
        if (this.isPressed("a") || this.isPressed("arrowleft")) vector.x -= 1;
        if (this.isPressed("d") || this.isPressed("arrowright")) vector.x += 1;

        // Normalize diagonal movement
        if (vector.x !== 0 && vector.z !== 0) {
            const length = Math.sqrt(vector.x * vector.x + vector.z * vector.z);
            vector.x /= length;
            vector.z /= length;
        }
        return vector;
    }
}
