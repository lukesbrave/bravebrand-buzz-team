# BraveBrand Team

Recruit your AI team to build and grow a Digital Home you own.

## Install in Buzz or Digital Home Workrooms

1. Open **Settings → Plugins → Manage plugins → Add**.
2. Paste **https://github.com/lukesbrave/bravebrand-buzz-team**.
3. Leave **Branch or tag blank** and click **Find**.
4. Select **BraveBrand Team** in **dist**, review access, then install/enable.
5. Open **BraveBrand Team** and enter your access link from the Skool classroom.

Connect Goose, Claude or Codex in **Settings → Agent setup** before recruiting. With Goose, hires use the provider and model you set in Buzz. Standard and Premium members use the
same plugin. Membership access links are provided separately in the classroom.

The same public plugin works in ordinary Buzz and Digital Home Workrooms.
Hiring uses the agent card’s model for Claude and your configured defaults for
Goose or Codex, without an extra model-selection step.
Use the default branch; the server pilot branch is not the client install.

## Already installed?

Open the plugin's details in Settings, choose **Check for updates**, then
**Update** and confirm the review. Do not delete the plugin or rehire employees.

This updates the recruiting page, including its branding and Premium access
screen. It does not replace existing employees or chats, and it leaves their
training alone until you choose **Update training**.
See [installation and update instructions](releases/GITHUB-INSTALL.md).

The sidebar uses the BB monogram; the plugin listing uses the BRAVE wordmark.

## Training

Hiring also puts the employee's training on your computer, in the skills folder
their agent setup reads. For someone you hired earlier, open them on the team
page and choose **Update training**. Skills you changed yourself are left as they
are, and anything replaced is first copied to `~/.bravebrand/training-backups`.

For this the plugin asks to start `tar`, the unpacking tool that comes with macOS
and Windows. If the training can't be added, the employee still joins and offers
to add it on their first job.
