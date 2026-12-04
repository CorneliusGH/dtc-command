// Import this first in any script: loads .env.local, then .env, the way Next does.
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
config({ quiet: true });
