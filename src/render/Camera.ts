import { mat4 } from 'wgpu-matrix';

export class Camera {
    position: number[] = [0, 10, 10];
    target: number[] = [0, 0, 0];
    up: number[] = [0, 1, 0];
    fov: number = 60 * Math.PI / 180;
    near: number = 0.1;
    far: number = 1000;

    // Orbit controls
    private orbitRadius: number = 12;
    private orbitAngleY: number = 0; // Horizontal rotation
    private orbitAngleX: number = 0.7; // Vertical rotation (in radians)
    private minAngleX: number = 0.1;
    private maxAngleX: number = 1.4;
    private targetX: number = 0;
    private targetZ: number = 0;

    private viewMatrix: Float32Array = mat4.identity();
    private projectionMatrix: Float32Array = mat4.identity();
    private viewProjMatrix: Float32Array = mat4.identity();

    // View matrix (camera position & orientation)
    getViewMatrix(): Float32Array {
        this.viewMatrix = mat4.lookAt(
            this.position as [number, number, number],
            this.target as [number, number, number],
            this.up as [number, number, number]
        );
        return this.viewMatrix;
    }

    // Projection matrix (3D to 2D)
    getProjectionMatrix(aspect: number): Float32Array {
        this.projectionMatrix = mat4.perspective(
            this.fov,
            aspect,
            this.near,
            this.far
        );
        return this.projectionMatrix;
    }

    // Combined view-projection matrix
    getViewProjMatrix(aspect: number): Float32Array {
        this.getViewMatrix();
        this.getProjectionMatrix(aspect);
        this.viewProjMatrix = mat4.multiply(this.projectionMatrix, this.viewMatrix);
        return this.viewProjMatrix;
    }

    // Set camera position directly
    setPosition(x: number, y: number, z: number): void {
        this.position[0] = x;
        this.position[1] = y;
        this.position[2] = z;
    }

    // Set camera target directly
    setTarget(x: number, y: number, z: number): void {
        this.target[0] = x;
        this.target[1] = y;
        this.target[2] = z;
    }

    // Get view position for shader
    getViewPosition(): Float32Array {
        return new Float32Array(this.position);
    }

    // Orbit controls - rotate camera around target
    orbit(deltaX: number, deltaY: number): void {
        this.orbitAngleY += deltaX * 0.01;
        this.orbitAngleX -= deltaY * 0.01;

        // Clamp vertical angle
        this.orbitAngleX = Math.max(this.minAngleX, Math.min(this.maxAngleX, this.orbitAngleX));

        this.updateOrbitPosition();
    }

    // Update camera position based on orbit angles
    private updateOrbitPosition(): void {
        const x = this.orbitRadius * Math.sin(this.orbitAngleX) * Math.cos(this.orbitAngleY);
        const y = this.orbitRadius * Math.cos(this.orbitAngleX);
        const z = this.orbitRadius * Math.sin(this.orbitAngleX) * Math.sin(this.orbitAngleY);

        this.position[0] = this.targetX + x;
        this.position[1] = y;
        this.position[2] = this.targetZ + z;
        this.target[0] = this.targetX;
        this.target[1] = 0;
        this.target[2] = this.targetZ;
    }

    // Follow player with orbit-style camera
    followPlayer(playerX: number, playerZ: number): void {
        this.targetX = playerX;
        this.targetZ = playerZ;
        this.updateOrbitPosition();
    }

    // Zoom in/out with orbit controls
    zoom(delta: number): void {
        this.orbitRadius += delta * 0.5;
        this.orbitRadius = Math.max(3, Math.min(30, this.orbitRadius));
        this.updateOrbitPosition();
    }
}
