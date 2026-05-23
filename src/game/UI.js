export class GameUI {
  constructor(onBuyItemCallback) {
    this.onBuyItem = onBuyItemCallback;

    // Cache DOM Elements
    this.hud = document.getElementById('ui-hud');
    this.buyMenu = document.getElementById('buy-menu');
    this.instructions = document.getElementById('instructions');
    this.roundEndOverlay = document.getElementById('round-end-overlay');
    
    this.healthText = document.getElementById('health-text');
    this.healthFill = document.getElementById('health-bar-fill');
    
    this.shieldText = document.getElementById('shield-text');
    this.shieldFill = document.getElementById('shield-bar-fill');
    
    this.activeWeaponName = document.getElementById('active-weapon-name');
    this.ammoClip = document.getElementById('ammo-clip');
    this.ammoReserve = document.getElementById('ammo-reserve');
    
    this.chargesQ = document.getElementById('charges-q');
    this.chargesE = document.getElementById('charges-e');
    this.chargesC = document.getElementById('charges-c');

    this.slotQ = document.getElementById('ability-q');
    this.slotE = document.getElementById('ability-e');
    this.slotC = document.getElementById('ability-c');
    
    this.timerText = document.getElementById('round-timer');
    this.phaseText = document.getElementById('round-phase');
    this.scoreAttackers = document.getElementById('score-attackers');
    this.scoreDefenders = document.getElementById('score-defenders');
    
    this.buyCashText = document.getElementById('buy-menu-cash');
    this.killFeed = document.getElementById('kill-feed');
    
    this.alertBanner = document.getElementById('alert-banner');
    this.alertTitle = document.getElementById('alert-title');
    this.alertSubtitle = document.getElementById('alert-subtitle');
    
    this.progressContainer = document.getElementById('progress-container');
    this.progressLabel = document.getElementById('progress-label');
    this.progressBarFill = document.getElementById('progress-bar-fill');
    
    this.damageVignette = document.getElementById('damage-vignette');
    this.hitmarker = document.getElementById('hitmarker');

    this.setupBuyMenuListeners();
  }

  setupBuyMenuListeners() {
    const cards = document.querySelectorAll('.buy-card');
    cards.forEach(card => {
      card.addEventListener('click', () => {
        const itemKey = card.getAttribute('data-item');
        if (this.onBuyItem) {
          this.onBuyItem(itemKey);
        }
      });
    });
  }

  showInstructions() {
    this.instructions.classList.remove('hidden');
    this.hud.classList.add('hidden');
    this.buyMenu.classList.add('hidden');
    this.roundEndOverlay.classList.add('hidden');
  }

  hideInstructions() {
    this.instructions.classList.add('hidden');
    this.hud.classList.remove('hidden');
  }

  toggleBuyMenu(show, currentCash, weaponsOwned, abilityCharges) {
    if (show) {
      this.buyMenu.classList.remove('hidden');
      this.updateBuyMenuState(currentCash, weaponsOwned, abilityCharges);
    } else {
      this.buyMenu.classList.add('hidden');
    }
  }

  updateBuyMenuState(cash, weaponsOwned, abilities) {
    this.buyCashText.textContent = `$${cash}`;

    // Loop through cards and disable/enable based on money and ownership
    const cards = document.querySelectorAll('.buy-card');
    cards.forEach(card => {
      const itemKey = card.getAttribute('data-item');
      let price = 0;
      let disabled = false;
      let owned = false;

      switch (itemKey) {
        case 'classic':
          price = 0;
          owned = weaponsOwned.classic;
          break;
        case 'vandal':
          price = 2900;
          owned = weaponsOwned.vandal;
          break;
        case 'heavy-armor':
          price = 1000;
          // Owned if shield is full
          owned = weaponsOwned.shieldFull;
          break;
        case 'smoke':
          price = 100;
          owned = abilities.smoke.charges >= abilities.smoke.maxCharges;
          break;
        case 'dash':
          price = 150;
          owned = abilities.dash.charges >= abilities.dash.maxCharges;
          break;
        case 'wall':
          price = 200;
          owned = abilities.wall.charges >= abilities.wall.maxCharges;
          break;
      }

      // Check if player has enough money
      if (cash < price && !owned) {
        disabled = true;
      }

      if (disabled) {
        card.classList.add('disabled');
      } else {
        card.classList.remove('disabled');
      }

      if (owned) {
        card.classList.add('owned');
      } else {
        card.classList.remove('owned');
      }
    });
  }

  updateHUD(player, gamePhase, timeString, scores, activeAbility) {
    // 1. Health & Shield
    const hp = Math.max(0, Math.ceil(player.hp));
    const shield = Math.max(0, Math.ceil(player.shield));
    
    this.healthText.textContent = hp;
    this.healthFill.style.width = `${hp}%`;

    this.shieldText.textContent = shield;
    this.shieldFill.style.width = `${(shield / 50) * 100}%`;
    
    const shieldWrapper = document.querySelector('.shield-container');
    if (shield <= 0) {
      shieldWrapper.style.opacity = '0.3';
    } else {
      shieldWrapper.style.opacity = '1';
    }

    // 2. Weapon & Ammo
    const weapon = player.weapons.current;
    const ammoState = player.weapons.state;

    this.activeWeaponName.textContent = weapon.name;
    
    if (player.weapons.reloading) {
      this.ammoClip.textContent = 'RELOAD';
      this.ammoClip.style.fontSize = '1.3rem';
      this.ammoReserve.textContent = ammoState.reserve;
    } else {
      this.ammoClip.textContent = ammoState.clip;
      this.ammoClip.style.fontSize = '2.4rem';
      this.ammoReserve.textContent = ammoState.reserve;
    }

    // Highlight slots depending on bullet reserves or critical clip ammo
    if (ammoState.clip <= Math.ceil(weapon.clipSize * 0.25) && !player.weapons.reloading) {
      this.ammoClip.style.color = '#ff4655';
    } else {
      this.ammoClip.style.color = '';
    }

    // 3. Abilities UI representation
    const am = player.abilities;
    this.updateAbilitySlot(this.chargesQ, this.slotQ, am.abilities.smoke, activeAbility === 'smoke');
    this.updateAbilitySlot(this.chargesE, this.slotE, am.abilities.dash, activeAbility === 'dash');
    this.updateAbilitySlot(this.chargesC, this.slotC, am.abilities.wall, activeAbility === 'wall');

    // 4. Timer & Match Scores
    this.timerText.textContent = timeString;
    this.phaseText.textContent = gamePhase;
    this.scoreAttackers.textContent = scores.attackers;
    this.scoreDefenders.textContent = scores.defenders;
  }

  updateAbilitySlot(chargesEl, slotEl, ability, isActive) {
    // Generate dot bullets representation
    let dots = '';
    for (let i = 0; i < ability.maxCharges; i++) {
      dots += i < ability.charges ? '•' : '◦';
    }
    chargesEl.textContent = dots;

    if (ability.charges <= 0) {
      slotEl.style.opacity = '0.25';
    } else {
      slotEl.style.opacity = '1';
    }

    if (isActive) {
      slotEl.classList.add('active');
    } else {
      slotEl.classList.remove('active');
    }
  }

  showSpikeProgressBar(label, progress) {
    this.progressContainer.classList.remove('hidden');
    this.progressLabel.textContent = label;
    this.progressBarFill.style.width = `${progress * 100}%`;
  }

  hideSpikeProgressBar() {
    this.progressContainer.classList.add('hidden');
  }

  showAlertBanner(title, subtitle) {
    this.alertBanner.classList.remove('hidden');
    this.alertTitle.textContent = title;
    this.alertSubtitle.textContent = subtitle;
  }

  hideAlertBanner() {
    this.alertBanner.classList.add('hidden');
  }

  triggerDamageVignette() {
    this.damageVignette.classList.add('active');
    setTimeout(() => {
      this.damageVignette.classList.remove('active');
    }, 200);
  }

  triggerHitmarker() {
    this.hitmarker.classList.add('active');
    // Force DOM reflow to restart animation
    this.hitmarker.offsetHeight;
    setTimeout(() => {
      this.hitmarker.classList.remove('active');
    }, 150);
  }

  addToKillFeed(killer, victim, weaponName, isPlayerKiller) {
    const item = document.createElement('div');
    item.className = 'kill-feed-item';
    if (isPlayerKiller) {
      item.style.borderLeftColor = 'var(--color-green)';
    }

    const killerSpan = document.createElement('span');
    killerSpan.className = 'kill-feed-killer';
    if (isPlayerKiller) killerSpan.style.color = 'var(--color-green)';
    killerSpan.textContent = killer;

    const weaponSpan = document.createElement('span');
    weaponSpan.className = 'kill-feed-weapon';
    weaponSpan.textContent = weaponName;

    const victimSpan = document.createElement('span');
    victimSpan.className = 'kill-feed-victim';
    victimSpan.textContent = victim;

    item.appendChild(killerSpan);
    item.appendChild(weaponSpan);
    item.appendChild(victimSpan);

    this.killFeed.appendChild(item);

    // Auto remove after 4 seconds
    setTimeout(() => {
      item.remove();
    }, 4000);
  }

  showRoundEnd(victory, reason, attackersScore, defendersScore, cashReward) {
    this.roundEndOverlay.classList.remove('hidden');
    const titleEl = document.getElementById('round-result-title');
    const reasonEl = document.getElementById('round-result-reason');
    const scoreEl = document.getElementById('round-end-score');
    const cashEl = document.getElementById('round-end-cash');

    if (victory) {
      titleEl.className = 'victory-text';
      titleEl.textContent = 'RAUNT KAZANILDI';
      reasonEl.textContent = reason;
      cashEl.textContent = `+$${cashReward}`;
      cashEl.style.color = 'var(--color-green)';
    } else {
      titleEl.className = 'defeat-text';
      titleEl.textContent = 'RAUNT KAYBEDİLDİ';
      reasonEl.textContent = reason;
      cashEl.textContent = `+$${cashReward}`;
      cashEl.style.color = 'var(--color-red)';
    }

    scoreEl.textContent = `${attackersScore} - ${defendersScore}`;
  }

  hideRoundEnd() {
    this.roundEndOverlay.classList.add('hidden');
  }
}
