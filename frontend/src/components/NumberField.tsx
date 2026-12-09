import { NumberInput, type NumberInputProps } from './ui/NumberInput'

/** Thin alias around the shared NumberInput so every form uses the same big numeric field. */
export default function NumberField(props: NumberInputProps) {
  return <NumberInput {...props} />
}
