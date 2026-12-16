@smoke @regression @web
# Example.com navigation

Given open /
When expect title contains Example Domain
And scroll down
Then expect url contains example.com
