/** Reads the entry when something may have changed it, and when the writer comes back. */
export const createServerReads = ({
  receive,
  begin,
  end,
}: {
  /** Reads the entry and hands it to the page. */
  readonly receive: () => Promise<void>;
  /** Typing waits from here to `end`. */
  readonly begin: () => void;
  readonly end: () => void;
}) => {
  let returning: Promise<void> | undefined;
  return {
    /**
     * The events of a return also ask for a refresh. It shares the return's
     * read, so typing isn't let go while a second one is still on its way.
     */
    refresh: (): Promise<void> => returning ?? receive(),
    returned: (): void => {
      begin();
      const read = receive();
      returning = read;
      const settle = () => {
        if (returning === read) {
          returning = undefined;
          end();
        }
      };
      read.then(settle, settle);
    },
    stop: (): void => {
      returning = undefined;
      end();
    },
  };
};
