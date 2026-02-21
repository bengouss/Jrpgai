/**
 * Input manager for keyboard and mouse input
 */
export class InputManager {
    private keys: Map<string, boolean> = new Map();
    private mouseButtons: Map<number, boolean> = new Map();

    // Mouse drag tracking for camera controls
    private _isDragging: boolean = false;
    private lastMouseX: number = 0;
    private lastMouseY: number = 0;
    private mouseDeltaX: number = 0;
    private mouseDeltaY: number = 0;

    // Mouse movement for look
    private mouseX: number = 0;
    private mouseY: number = 0;
    private prevMouseX: number = 0;
    private prevMouseY: number = 0;

    constructor() {
        window.addEventListener("keydown", (e) => this.onKeyDown(e));
        window.addEventListener("keyup", (e) => this.onKeyUp(e));
        window.addEventListener("mousedown", (e) => this.onMouseDown(e));
        window.addEventListener("mouseup", (e) => this.onMouseUp(e));
        window.addEventListener("mousemove", (e) => this.onMouseMove(e));
        window.addEventListener("wheel", (e) => this.onWheel(e));
    }

    private onKeyDown(event: KeyboardEvent): void {
        this.keys.set(event.key.toLowerCase(), true);
    }

    private onKeyUp(event: KeyboardEvent): void {
        this.keys.set(event.key.toLowerCase(), false);
    }

    private onMouseDown(event: MouseEvent): void {
        this.mouseButtons.set(event.button, true);
        if (event.button === 0) { // Left click for drag
            this._isDragging = true;
            this.lastMouseX = event.clientX;
            this.lastMouseY = event.clientY;
        }
    }

    private onMouseUp(event: MouseEvent): void {
        this.mouseButtons.set(event.button, false);
        if (event.button === 0) {
            this._isDragging = false;
        }
    }

    private onMouseMove(event: MouseEvent): void {
        this.mouseX = event.clientX;
        this.mouseY = event.clientY;

        // Track mouse delta when dragging
        if (this._isDragging) {
            this.mouseDeltaX = event.clientX - this.lastMouseX;
            this.mouseDeltaY = event.clientY - this.lastMouseY;
            this.lastMouseX = event.clientX;
            this.lastMouseY = event.clientY;
        } else {
            this.mouseDeltaX = 0;
            this.mouseDeltaY = 0;
        }

        this.prevMouseX = event.clientX;
        this.prevMouseY = event.clientY;
    }

    private onWheel(event: WheelEvent): void {
        event.preventDefault();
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

    // Get mouse delta for camera orbit (call and consume)
    getMouseDelta(): { x: number; y: number } {
        const delta = { x: this.mouseDeltaX, y: this.mouseDeltaY };
        this.mouseDeltaX = 0;
        this.mouseDeltaY = 0;
        return delta;
    }

    // Get wheel delta for zooming
    getWheelDelta(): number {
        return (window as any).lastWheelDelta || 0;
    }

    // Set wheel delta (called from wheel event handler in game)
    setWheelDelta(delta: number): void {
        (window as any).lastWheelDelta = delta;
    }

    isDragging(): boolean {
        return this._isDragging;
    }
}
