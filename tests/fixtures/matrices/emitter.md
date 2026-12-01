# Emitter

How an `Emitter` transitions between `active` and `destroyed` states and resolves listener delivery, registration state, and error routing across every public operation and reentrancy context.

## Reading

- Each row is one rule evaluated over flat subject fields `{ from, event, inEmit, listener, errorHook }`.
- Blank condition cells impose no restriction on that axis.
- Every active row concludes all four outcome keys (`to`, `delivery`, `registration`, `errorRoute`).
- All rows hold against the current `Emitter` implementation (`state` is `holds`).

## Axes

| column       | part      | from                                                                               |
| ------------ | --------- | ---------------------------------------------------------------------------------- |
| from         | condition | `Emitter.destroyed` prior to the operation (`active` or `destroyed`)               |
| event        | condition | Public method invoked (`on`, `once`, `off`, `emit`, `clear`, `destroy`)            |
| inEmit       | condition | Reentrancy state (`false` outside `emit`, `true` inside a running `emit` listener) |
| listener     | condition | Listener state on the target event (`absent`, `on`, `once`, `throwing`)            |
| errorHook    | condition | `EmitterOptions.error` hook (`absent`, `present`, `throwing`)                      |
| to           | outcome   | `Emitter.destroyed` after the operation (`active` or `destroyed`)                  |
| delivery     | outcome   | Listener invocation outcome (`delivered`, `deferred`, `skipped`, `idle`)           |
| registration | outcome   | Listener inventory change (`added`, `removed`, `cleared`, `retained`, `unchanged`) |
| errorRoute   | outcome   | Error routing outcome (`routed`, `contained`, `swallowed`, `unused`)               |

## Transitions and rules

| id         | from      | event                                 | inEmit | listener               | errorHook | to        | delivery  | registration | errorRoute | why                                                                                                                      | state | today |
| ---------- | --------- | ------------------------------------- | ------ | ---------------------- | --------- | --------- | --------- | ------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------ | ----- | ----- |
| emitter-1  | active    | on \| once                            | false  |                        |           | active    | idle      | added        | unused     | Registering outside emit adds the listener immediately.                                                                  | holds |       |
| emitter-2  | active    | on \| once                            | true   |                        |           | active    | deferred  | added        | unused     | Registering during emit adds the listener and defers delivery past the active snapshot.                                  | holds |       |
| emitter-3  | active    | off                                   |        | absent                 |           | active    | idle      | unchanged    | unused     | Removing an absent listener leaves registrations unchanged.                                                              | holds |       |
| emitter-4  | active    | off                                   | false  | on \| once \| throwing |           | active    | idle      | removed      | unused     | Removing a listener outside emit drops both plain and once registrations.                                                | holds |       |
| emitter-5  | active    | off                                   | true   | on \| once             |           | active    | delivered | removed      | unused     | Removing a sibling during emit drops future calls while the active snapshot still delivers this round.                   | holds |       |
| emitter-6  | active    | off                                   | true   | throwing               | absent    | active    | delivered | removed      | swallowed  | Removing a throwing sibling during emit lets the active snapshot deliver and swallows its throw with no error hook.      | holds |       |
| emitter-7  | active    | off                                   | true   | throwing               | present   | active    | delivered | removed      | routed     | Removing a throwing sibling during emit lets the active snapshot deliver and routes its throw to the error hook.         | holds |       |
| emitter-8  | active    | off                                   | true   | throwing               | throwing  | active    | delivered | removed      | contained  | Removing a throwing sibling during emit lets the active snapshot deliver and contains a throw from the error hook.       | holds |       |
| emitter-9  | active    | emit                                  |        | absent                 |           | active    | skipped   | unchanged    | unused     | Emitting an event with no listeners skips delivery.                                                                      | holds |       |
| emitter-10 | active    | emit                                  |        | on                     |           | active    | delivered | retained     | unused     | Emitting to a persistent listener delivers synchronously and retains it.                                                 | holds |       |
| emitter-11 | active    | emit                                  |        | once                   |           | active    | delivered | removed      | unused     | Emitting to a once listener delivers synchronously and removes it.                                                       | holds |       |
| emitter-12 | active    | emit                                  |        | throwing               | absent    | active    | delivered | retained     | swallowed  | Emitting to a throwing listener with no error hook swallows the throw silently.                                          | holds |       |
| emitter-13 | active    | emit                                  |        | throwing               | present   | active    | delivered | retained     | routed     | Emitting to a throwing listener routes the error and event name to the error hook.                                       | holds |       |
| emitter-14 | active    | emit                                  |        | throwing               | throwing  | active    | delivered | retained     | contained  | Emitting to a throwing listener with a throwing error hook contains the handler throw without recursion.                 | holds |       |
| emitter-15 | active    | clear                                 |        | absent                 |           | active    | idle      | unchanged    | unused     | Clearing an empty event leaves registrations unchanged while remaining active.                                           | holds |       |
| emitter-16 | active    | clear                                 | false  | on \| once \| throwing |           | active    | idle      | cleared      | unused     | Clearing outside emit drops listeners while keeping the emitter active.                                                  | holds |       |
| emitter-17 | active    | clear                                 | true   | on \| once             |           | active    | delivered | cleared      | unused     | Clearing during emit drops future calls while the active snapshot still delivers this round.                             | holds |       |
| emitter-18 | active    | clear                                 | true   | throwing               | absent    | active    | delivered | cleared      | swallowed  | Clearing during emit with a throwing sibling lets the active snapshot deliver and swallows its throw with no error hook. | holds |       |
| emitter-19 | active    | clear                                 | true   | throwing               | present   | active    | delivered | cleared      | routed     | Clearing during emit with a throwing sibling lets the active snapshot deliver and routes its throw to the error hook.    | holds |       |
| emitter-20 | active    | clear                                 | true   | throwing               | throwing  | active    | delivered | cleared      | contained  | Clearing during emit with a throwing sibling lets the active snapshot deliver and contains a throw from the error hook.  | holds |       |
| emitter-21 | active    | destroy                               |        | absent                 |           | destroyed | idle      | unchanged    | unused     | Destroying an active emitter with no listeners transitions to destroyed.                                                 | holds |       |
| emitter-22 | active    | destroy                               | false  | on \| once \| throwing |           | destroyed | idle      | cleared      | unused     | Destroying outside emit clears all listeners and transitions to destroyed.                                               | holds |       |
| emitter-23 | active    | destroy                               | true   | on \| once             |           | destroyed | delivered | cleared      | unused     | Destroying during emit transitions to destroyed while the active snapshot still delivers this round.                     | holds |       |
| emitter-24 | active    | destroy                               | true   | throwing               |           | destroyed | delivered | cleared      | swallowed  | Destroying during emit clears the error hook before the snapshotted throwing sibling runs, so its throw is swallowed.    | holds |       |
| emitter-25 | destroyed | on \| once \| off \| clear \| destroy |        |                        |           | destroyed | idle      | unchanged    | unused     | Registration, removal, clear, and destroy calls on a destroyed emitter are no-ops.                                       | holds |       |
| emitter-26 | destroyed | emit                                  |        |                        |           | destroyed | skipped   | unchanged    | unused     | Emitting on a destroyed emitter skips delivery and remains destroyed.                                                    | holds |       |
