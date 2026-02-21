import { mat4 } from 'wgpu-matrix';

export class Camera {
    position: number[] = [0, 10, 10];
    target: number[] = [0, 0, 0];
    up: number[] = [0, 1, 0];
    fov: number = 60 * Math.PI / 180;
    near: number = 0.1;
    far: number = 1000;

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

    // Follow player with isometric-style camera
    followPlayer(playerX: number, playerZ: number): void {
        this.position[0] = playerX;
        this.position[2] = playerZ + 12;
        this.position[1] = 10;

        this.target[0] = playerX;
        this.target[1] = 0;
        this.target[2] = playerZ;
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
}
