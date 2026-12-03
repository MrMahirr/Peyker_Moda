const modalStack: string[] = [];

export const pushModal = (id: string): void => {
  const existingIndex = modalStack.indexOf(id);
  if (existingIndex !== -1) {
    modalStack.splice(existingIndex, 1);
  }
  modalStack.push(id);
};

export const removeModal = (id: string): void => {
  const index = modalStack.indexOf(id);
  if (index !== -1) {
    modalStack.splice(index, 1);
  }
};

export const isTopModal = (id: string): boolean => {
  return modalStack.length > 0 && modalStack[modalStack.length - 1] === id;
};
