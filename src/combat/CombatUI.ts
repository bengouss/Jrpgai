import type { Player } from '../player/Player.js';
import type { Enemy } from '../enemy/Enemy.js';

/**
 * Combat UI manager
 */
export class CombatUI {
    private combatUI: HTMLElement;
    private enemyHealthFill: HTMLElement;
    private enemyHealthText: HTMLElement;
    private enemyName: HTMLElement;
    private playerHealthFill: HTMLElement;
    private playerHealthText: HTMLElement;
    private message: HTMLElement;
    private attackBtn: HTMLButtonElement;
    private defendBtn: HTMLButtonElement;
    private fleeBtn: HTMLButtonElement;
    private victoryScreen: HTMLElement;
    private defeatScreen: HTMLElement;

    constructor() {
        this.combatUI = document.getElementById('combat-ui')!;
        this.enemyHealthFill = document.getElementById('enemy-health')!;
        this.enemyHealthText = document.getElementById('enemy-health-text')!;
        this.enemyName = document.getElementById('enemy-name')!;
        this.playerHealthFill = document.getElementById('player-health')!;
        this.playerHealthText = document.getElementById('player-health-text')!;
        this.message = document.getElementById('combat-message')!;
        this.attackBtn = document.getElementById('attack-btn') as HTMLButtonElement;
        this.defendBtn = document.getElementById('defend-btn') as HTMLButtonElement;
        this.fleeBtn = document.getElementById('flee-btn') as HTMLButtonElement;
        this.victoryScreen = document.getElementById('victory-screen')!;
        this.defeatScreen = document.getElementById('defeat-screen')!;
    }

    showCombatUI(player: Player, enemies: Enemy[]): void {
        this.combatUI.style.display = 'block';
        this.victoryScreen.style.display = 'none';
        this.defeatScreen.style.display = 'none';

        // Update enemy info
        const aliveEnemy = enemies.find(e => e.getHealth().isAlive());
        if (aliveEnemy) {
            this.enemyName.textContent = aliveEnemy.getName();
        }
    }

    hideCombatUI(): void {
        this.combatUI.style.display = 'none';
        this.victoryScreen.style.display = 'none';
        this.defeatScreen.style.display = 'none';
    }

    updateHealthBars(): void {
        // This will be called externally with current combat state
    }

    updatePlayerHealth(current: number, max: number): void {
        const percent = (current / max) * 100;
        this.playerHealthFill.style.width = `${percent}%`;
        this.playerHealthText.textContent = `${current}/${max}`;
    }

    updateEnemyHealth(current: number, max: number): void {
        const percent = (current / max) * 100;
        this.enemyHealthFill.style.width = `${percent}%`;
        this.enemyHealthText.textContent = `${current}/${max}`;
    }

    setMessage(text: string): void {
        this.message.textContent = text;
    }

    enableActions(enabled: boolean): void {
        this.attackBtn.disabled = !enabled;
        this.defendBtn.disabled = !enabled;
        this.fleeBtn.disabled = !enabled;
    }

    showVictoryScreen(): void {
        this.victoryScreen.style.display = 'block';
    }

    showDefeatScreen(): void {
        this.defeatScreen.style.display = 'block';
    }

    getAttackButton(): HTMLButtonElement {
        return this.attackBtn;
    }

    getDefendButton(): HTMLButtonElement {
        return this.defendBtn;
    }

    getFleeButton(): HTMLButtonElement {
        return this.fleeBtn;
    }

    getContinueButton(): HTMLButtonElement | null {
        return document.getElementById('continue-btn') as HTMLButtonElement;
    }

    getRetryButton(): HTMLButtonElement | null {
        return document.getElementById('retry-btn') as HTMLButtonElement;
    }
}
