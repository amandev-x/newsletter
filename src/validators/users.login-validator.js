import { checkSchema } from "express-validator";

const loginSchema = checkSchema({
  username: {
    in: ["body"],
    trim: true,
    notEmpty: {
      errorMessage: "Username is required",
    },
  },
  password: {
    in: ["body"],
    notEmpty: {
      errorMessage: "Password is required",
    },
  },
});

export default loginSchema;
