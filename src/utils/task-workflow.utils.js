const allowedTransitions = {
  todo: ["in-progress"],
  "in-progress": ["todo", "review"],
  review: ["in-progress", "todo", "done"],
  done: [],

};


const canTransitionTaskStatus = (currentStatus, role, toStatus) => {
  if(currentStatus === toStatus){
    return false;
  }

  if (role === "admin") {
    return true;
  }

  return allowedTransitions[currentStatus].includes(toStatus);
};


export { canTransitionTaskStatus };