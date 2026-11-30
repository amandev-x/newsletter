import bcrypt from "bcrypt";

async function comparePassword(plainPassword, hashedPassword) {

  if(!plainPassword || !hashedPassword) {
    return false 
  }

  return await bcrypt.compare(plainPassword, hashedPassword)
}

export default comparePassword;
