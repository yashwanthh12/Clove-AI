export function preservePowerNotation() {
  return (tree) => {
    function visit(node) {
      const children = node.children
      if (!Array.isArray(children)) return

      children.forEach((child, index) => {
        const previous = children[index - 1]
        const next = children[index + 1]
        if (
          child.type !== 'strong'
          || typeof previous?.value !== 'string'
          || typeof next?.value !== 'string'
          || !/\w$/.test(previous.value)
          || !/^\d/.test(next.value)
        ) return

        const innerText = child.children
          .map((part) => part.value ?? '')
          .join('')
        if (!/^\d/.test(innerText) || !/[+\-*/=^]/.test(innerText) || !/[A-Za-z)]$/.test(innerText)) return

        child.type = 'text'
        child.value = `**${innerText}**`
        delete child.children
      })

      children.forEach(visit)
    }

    visit(tree)
  }
}
