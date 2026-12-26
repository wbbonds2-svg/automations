# Run the HQ 24/7 in the cloud

The HQ moves off the PC onto a small rented server. Agents keep working with every PC off, and the
dashboard opens from any PC or phone signed in to the owner's Tailscale account. It is not on the public internet.

You need: an AWS Lightsail account (card required, 18+), and a free Tailscale account.

1. **PC that has the HQ:** install Tailscale (tailscale.com/download) and sign in. Install it on the phone and
   other PC too, same account.
2. **PC:** close the HQ's black window and double-click `update.bat`, so `move-to-cloud.bat` appears in the folder.
3. **lightsail.aws.amazon.com:** Create instance > Linux/Unix > OS Only > Ubuntu 24.04 > the 1 GB plan > Create.
   In its Networking tab, no extra ports need opening.
4. Click **Connect using SSH** and paste:

       curl -fsSL https://raw.githubusercontent.com/wbbonds2-svg/automations/refs/heads/claude/ai-company-dashboard-2ct98s/hq/cloud/hq.sh -o hq.sh && sudo bash hq.sh setup

   Open the Tailscale link(s) it prints and approve.
5. **PC:** double-click `move-to-cloud.bat`.
6. **Server window:** `sudo hq import`. It prints the HQ's new address.
7. **Gmail:** in Google Cloud > Clients > HQ, add the redirect URI it prints (keep the old one), then use
   Settings > Connect Gmail at the new address.

Day to day: `sudo hq update` (new version, data kept), `sudo hq status`, `sudo hq logs`.
Never run the PC copy and the cloud copy together; `start.bat` refuses after a move. The PC's files stay as a backup.
To stop paying, delete the instance in Lightsail (stopping it is not enough).
