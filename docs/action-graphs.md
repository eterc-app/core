# Action graphs

Action graphs are the platform's safe automation layer. They reuse the existing flow engine
instead of introducing a second executable model.

## Triggers

- page load
- button / widget event
- form submit
- record create/update/delete events
- schedule
- webhook

## Steps

`query`, `create`, `update`, `delete`, `capability`, `formula`, `branch`, `loop`, `notify`,
`email`, `http`, `ai`, `approval` and `delay`.

Steps run on the server with scoped variables and typed outputs such as `steps.create.id`.
Branch conditions are declarative; there is no `eval` or `new Function`.

### Capability step

Action graphs can call a registered capability:

```json
{
  "type": "capability",
  "options": {
    "capability": "commerce.checkout",
    "input": {
      "items": "{{ $trigger.payload.items }}",
      "paid": 10
    }
  }
}
```

The flow principal, role and app/page context are carried into `run_capability`, so managed
collections and capability role gates still apply. The step output is the capability's typed
result and is available to later steps as `$last` or `steps.<key>`.

## Widget events

A widget event can call:

```json
{ "type": "capability", "capability": "commerce.checkout", "input": { "items": [] } }
```

or an app page action:

```json
{ "type": "action", "action_id": "run", "flow_id": "flow-id" }
```

The runtime posts to `data_capability_run` or `data_action_run`.

## Building a helpdesk without code

1. Create ticket, message and status collections.
2. Add list/detail pages and a generic form.
3. Add an action graph on ticket create: create a message, notify the assignee, branch on priority.
4. Add an approval step for high-priority tickets.
5. Add reports for open tickets and response time.

Every write to a managed collection still goes through a capability. The action graph composes
capabilities and CRUD steps; it does not bypass the managed-collection guard.
