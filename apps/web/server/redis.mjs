import { createClient } from "redis";

export function redisBus(url, onDelivery, prefix = "krikbuzz") {
  if (!url)
    return {
      ready: () => false,
      publication: async () => {},
      close: async () => {},
    };
  const publisher = createClient({ url, disableOfflineQueue: true });
  const subscriber = publisher.duplicate();
  let connected = false;
  const channel = prefix + ":deliveries";
  publisher.on("error", () => {});
  subscriber.on("error", () => {});
  void publisher.connect().catch(() => {});
  void subscriber
    .connect()
    .then(async () => {
      await subscriber.subscribe(channel, onDelivery);
      connected = true;
    })
    .catch(() => {});
  return {
    ready: () => connected && publisher.isReady && subscriber.isReady,
    async publication(seq) {
      if (publisher.isReady)
        await publisher.publish(channel, String(seq)).catch(() => {});
    },
    async close() {
      if (subscriber.isOpen) subscriber.destroy();
      if (publisher.isOpen) publisher.destroy();
    },
  };
}
