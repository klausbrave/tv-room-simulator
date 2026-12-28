import { transport } from './transport.js'
self.onmessage = ({ data }) => {
  const bytes = transport(data)
  self.postMessage(bytes, [bytes.buffer])
}
