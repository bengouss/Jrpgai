import type { Player } from '../player/Player.js';
import type { Enemy } from '../enemy/Enemy.js';
import type { CombatUI } from './CombatUI.js';

/**
 * Combat action types
 */
export enum CombatActionType {
    ATTACK = "attack",
    DEFEND = "defend",
    FLEE = "flee"
}

/**
 * Combat state
 */
export enum CombatState {
    PLAYER_TURN = "player_turn",
    ENEMY_TURN = "enemy_turn",
    EXECUTING = "executing",
    VICTORY = "victory",
    DEFEAT = "defeat",
    FLEEING = "fleeing"
}

/**
 * Interface for combat participants (both Player and Enemy)
 */
interface CombatCharacter {
    getHealth(): { isAlive(): boolean; takeDamage(amount: number): number; currentHealth: number; maxHealth: number };
    getStats(): { attack: number; defense: number; speed: number };
    isDefending(): boolean;
    setDefending(value: boolean): void;
    getName?: () => string;
}

/**
 * Main combat system
 */
export class CombatSystem {
    private state: CombatState = CombatState.PLAYER_TURN;
    private player: Player;
    private enemies: Enemy[];
    private combatUI: CombatUI;
    private currentEnemyIndex: number = 0;
    private activeEnemyIndex: number = 0;

    constructor(player: Player, enemies: Enemy[], combatUI: CombatUI) {
        this.player = player;
        this.enemies = enemies;
        this.combatUI = combatUI;
    }

    start(): void {
        this.state = CombatState.PLAYER_TURN;
        this.activeEnemyIndex = 0;
        this.combatUI.showCombatUI(this.player, this.enemies);
        this.combatUI.updateHealthBars();
        this.combatUI.setMessage(`A wild ${this.enemies[0].getName()} appeared!`);
        this.combatUI.enableActions(true);
    }

    executePlayerAction(action: CombatActionType, targetIndex?: number): void {
        if (this.state !== CombatState.PLAYER_TURN) return;

        this.combatUI.enableActions(false);

        switch (action) {
            case CombatActionType.ATTACK:
                if (targetIndex !== undefined && this.enemies[targetIndex]) {
                    this.performAttack(this.player, this.enemies[targetIndex]);
                } else {
                    // Attack first alive enemy
                    const target = this.getFirstAliveEnemy();
                    if (target) {
                        this.performAttack(this.player, target);
                    }
                }
                break;
            case CombatActionType.DEFEND:
                this.performDefend(this.player);
                break;
            case CombatActionType.FLEE:
                this.attemptFlee();
                return;
        }

        this.endPlayerTurn();
    }

    private performAttack(attacker: CombatCharacter, target: CombatCharacter): void {
        const attackPower = attacker.isDefending() ? 0 : attacker.getStats().attack;
        const damage = this.calculateDamage(attackPower, target.getStats().defense);

        target.getHealth().takeDamage(damage);
        target.setDefending(false);

        const attackerName = (attacker as any) === this.player ? 'Player' : (attacker.getName ? attacker.getName() : 'Enemy');
        const targetName = (target as any) === this.player ? 'Player' : (target.getName ? target.getName() : 'Enemy');

        this.combatUI.setMessage(`${attackerName} attacked ${targetName} for ${damage} damage!`);
        this.combatUI.updateHealthBars();

        if (!target.getHealth().isAlive()) {
            this.combatUI.setMessage(`${targetName} was defeated!`);
        }
    }

    private performDefend(character: CombatCharacter): void {
        character.setDefending(true);
        const name = (character as any) === this.player ? 'Player' : (character.getName ? character.getName() : 'Enemy');
        this.combatUI.setMessage(`${name} is defending!`);
    }

    private calculateDamage(attack: number, defense: number): number {
        const baseDamage = Math.max(1, attack - defense / 2);
        const randomMultiplier = 0.9 + Math.random() * 0.2; // 0.9 to 1.1
        return Math.floor(baseDamage * randomMultiplier);
    }

    private endPlayerTurn(): void {
        this.state = CombatState.EXECUTING;

        setTimeout(() => {
            this.checkCombatEnd();
            if (this.state !== CombatState.VICTORY && this.state !== CombatState.DEFEAT) {
                this.state = CombatState.ENEMY_TURN;
                this.executeEnemyTurn();
            }
        }, 1000);
    }

    private executeEnemyTurn(): void {
        for (const enemy of this.enemies) {
            if (enemy.getHealth().isAlive()) {
                // Simple AI: 80% attack, 20% defend
                const roll = Math.random();
                if (roll < 0.8) {
                    this.performAttack(enemy, this.player);
                } else {
                    this.performDefend(enemy);
                }

                // Check if player died mid-turn
                if (!this.player.getHealth().isAlive()) {
                    this.state = CombatState.DEFEAT;
                    this.combatUI.showDefeatScreen();
                    return;
                }
            }
        }

        this.state = CombatState.PLAYER_TURN;
        this.combatUI.enableActions(true);
        this.combatUI.setMessage("Your turn!");
    }

    private checkCombatEnd(): void {
        if (!this.player.getHealth().isAlive()) {
            this.state = CombatState.DEFEAT;
            this.combatUI.showDefeatScreen();
            return;
        }

        if (this.enemies.every(e => !e.getHealth().isAlive())) {
            this.state = CombatState.VICTORY;
            this.combatUI.showVictoryScreen();
            return;
        }
    }

    private attemptFlee(): void {
        const fleeChance = 0.5; // 50% chance
        if (Math.random() < fleeChance) {
            this.state = CombatState.FLEEING;
            this.combatUI.setMessage("You fled successfully!");
            setTimeout(() => {
                this.combatUI.hideCombatUI();
            }, 1000);
        } else {
            this.combatUI.setMessage("Failed to flee!");
            setTimeout(() => {
                this.endPlayerTurn();
            }, 1000);
        }
    }

    private getFirstAliveEnemy(): Enemy | null {
        for (const enemy of this.enemies) {
            if (enemy.getHealth().isAlive()) {
                return enemy;
            }
        }
        return null;
    }

    getActiveEnemies(): Enemy[] {
        return this.enemies.filter(e => e.getHealth().isAlive());
    }

    getPlayer(): Player {
        return this.player;
    }

    getState(): CombatState {
        return this.state;
    }
}
