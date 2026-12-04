




let _vkMutating = false;

export function vkMutate(fn: () => void) {
  _vkMutating = true;
  try {
    fn();
  } finally {





    setTimeout(() => {
      _vkMutating = false;
    }, 0);
  }
}

export function isVkMutating() {return _vkMutating;}