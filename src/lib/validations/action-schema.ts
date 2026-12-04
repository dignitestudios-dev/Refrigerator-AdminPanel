// src/lib/validations/action-schema.ts
import { z } from 'zod';

export const actionReasonSchema = z.object({
  reason: z
    .string()
    .max(500, 'Reason cannot exceed 500 characters')
    .optional()
    .or(z.literal('')),
});

export type ActionReasonFormData = z.infer<typeof actionReasonSchema>;
