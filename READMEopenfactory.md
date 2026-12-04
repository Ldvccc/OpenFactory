# openclaw-factory — Source de vérité commune

Hackathon OpenClaw — Jumeau numérique d'usine automobile  
Équipe : Agent Machines (Antoine) · Agent Usine & Marché · Agent CEO

## Structure

```
data/
  layout.json         ← Plan complet : 6 postes, positions XY, variables, seuils, scénario panne ferrage
  stocks.json         ← Buffers entre postes + stocks composants (criticité dynamique)
  factory_state.json  ← État global temps réel : production, finances, alertes, chat
skills/
  etat-machines/SKILL.md    ← Instructions agent Antoine
  usine-marche/SKILL.md     ← Instructions agent usine
  ceo/SKILL.md              ← Instructions agent CEO
```

## Comment ça marche

Chaque agent et le simulateur lisent/écrivent dans les fichiers `data/`.  
→ Mettre à jour un fichier = tous les agents voient la modification immédiatement.

## Fichier clé par agent

| Agent | Fichier principal |
|-------|-------------------|
| Machines (Antoine) | `data/layout.json` (variables + seuils) + `data/factory_state.json` (alertes) |
| Usine & Marché | `data/stocks.json` + `data/factory_state.json` (production, finances) |
| CEO | `data/factory_state.json` (tout) |
| Simulateur | `data/layout.json` (lecture) + `data/factory_state.json` (écriture) |

## Scénario phare (démo jury)

Poste **Ferrage (P2)** — refroidissement dégradé :  
- T+10 min : alerte débit eau < 5 L/min, pince > 70°C  
- Agent diagnostique : circuit bouché (eau en entrée stable)  
- Options A/B/C simulées, recommandation B envoyée à l'astreinte  
- Dialogue en direct, validation humaine, application + suivi  

Coût si rien fait : **60 véhicules / 180 000 €**
