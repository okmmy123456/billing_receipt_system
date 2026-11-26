import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { getCompanies, createCompany, updateCompany, deleteCompany } from '../controllers/companyController';
import { requirePermission } from '../middleware/authMiddleware';

const router = Router();

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'public/logos/')
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    cb(null, uniqueSuffix + path.extname(file.originalname))
  }
});
const upload = multer({ storage: storage });

// Routes
router.get('/', getCompanies);
router.post('/', requirePermission('companies'), upload.single('logo'), createCompany);
router.put('/:id', requirePermission('companies'), upload.single('logo'), updateCompany);
router.delete('/:id', requirePermission('companies'), deleteCompany);

export default router;
