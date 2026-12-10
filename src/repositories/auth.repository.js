import User from '../models/user.model.js';


const createUser = async (userData) => {
  const newUser = await User.create(userData);

  return newUser;
};


const findUserByEmail =  async (email, includePassword = false) => {
  let query = User.findOne({ email });

  if(includePassword){
    query = query.select("+password");
  }

  return await query;
};


const findUserById = async (userId) => {
  return await User.findById(userId);
};


const updateUser = async (userId, updateData) => {

  return await User.findByIdAndUpdate(
    userId, 
    updateData,
    {
      returnDocument: "after",
      runValidators: true,
    }
  );
};


export { createUser, findUserByEmail, findUserById, updateUser };