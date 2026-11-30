import bcrypt from "bcrypt";

const saltRounds = 10;

async function hashPassword(plainPassword) {
  try {
    // Step 1: Hash the plain password
    const hashedPassword = await bcrypt.hash(plainPassword, saltRounds);
    return hashedPassword;
  } catch (error) {
    console.log("Error:", error);
  }
}

export default hashPassword;
