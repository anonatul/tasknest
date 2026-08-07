import { Router } from 'express';
import multer from 'multer';

import { studentsImportController } from './students.import.controller';

// In-memory multipart handling: the whole CSV is loaded once, parsed, and
// discarded. CSV imports are capped at 4 MB.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024 } });

export const studentsImportRouter = Router();

studentsImportRouter.post('/students/import', upload.single('file'), studentsImportController);
