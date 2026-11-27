import { createSample } from '../src/app/domain/sample.ts';
import { postgres } from '../src/app/engines/postgres.ts';

process.stdout.write(postgres.generate(createSample().model, { transaction: true }));
