const { Resend } = require("resend");
const prisma = require("../prisma/client");

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const EMAIL_FROM = process.env.EMAIL_FROM || "noreply@codefolio.dev";

async function processReminders() {
  try {
    const now = new Date();
    const pending = await prisma.contestReminder.findMany({
      where: {
        isSent: false,
        reminderTime: { lte: now },
      },
      include: {
        contest: true,
        user: true,
      },
    });

    if (pending.length === 0) return;

    for (const reminder of pending) {
      try {
        const { contest, user } = reminder;

        if (!contest || !user) {
          await prisma.contestReminder.update({
            where: { id: reminder.id },
            data: { isSent: true },
          });
          continue;
        }

        if (resend) {
          await resend.emails.send({
            from: `CodeFolio <${EMAIL_FROM}>`,
            to: user.email,
            subject: `Reminder: ${contest.name} starts soon!`,
            html: `
              <h2>Contest Reminder</h2>
              <p>Hi ${user.displayName || user.email},</p>
              <p><strong>${contest.name}</strong> is starting soon!</p>
              <p><strong>Platform:</strong> ${contest.platform}</p>
              <p><strong>Start Time:</strong> ${new Date(contest.startTime).toLocaleString()}</p>
              <p><a href="${contest.url}">Join Contest</a></p>
            `,
          });
        } else {
          console.log(
            `[Reminder] ${user.email} — ${contest.name} starting at ${contest.startTime}`
          );
        }

        await prisma.contestReminder.update({
          where: { id: reminder.id },
          data: { isSent: true },
        });
      } catch (err) {
        console.error(`Failed to send reminder ${reminder.id}:`, err);
      }
    }
  } catch (err) {
    console.error("Process reminders error:", err);
  }
}

module.exports = { processReminders };