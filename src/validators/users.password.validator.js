import { checkSchema } from "express-validator";

const changePasswordSchema = checkSchema({
  currentPassword: {
    in: "body",
    exists: { errorMessage: "Current password is required", bail: true },
    isString: { errorMessage: "Current password must be a string" },
  },
  newPassword: {
    in: "body",
    exists: { errorMessage: "New password is required", bail: true },
    isString: { errorMessage: "New password must be a string", bail: true },
    isLength: {
      options: { min: 8, max: 72 },
      errorMessage: "Password must be 8 to 72 characters",
    },
  },
});

export default changePasswordSchema;