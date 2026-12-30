import { trySyncPiSkills } from '../src/skills/pi-skills.mjs';
import { trySyncAgentSkills } from '../src/skills/skills.mjs';

// A dependency install or npx fetch is not a user-level setup request.
if (process.env.npm_config_global === 'true') {
  trySyncPiSkills();
  await trySyncAgentSkills();
}
