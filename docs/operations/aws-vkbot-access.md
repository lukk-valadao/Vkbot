# Acesso à VPS AWS do VKBot

- IP público atual da VPS AWS: `15.229.2.254`
- Usuário SSH: `ubuntu`
- Caminho local da chave SSH: `/home/shadows/Dev-Project/_Bots_/.ssh-vkbot/vkbot-aws-key.pem`
- Comando de acesso:

```bash
ssh -i /home/shadows/Dev-Project/_Bots_/.ssh-vkbot/vkbot-aws-key.pem ubuntu@15.229.2.254
```

- Observação: a chave `.pem` não deve ser copiada para o repositório nem exibida em logs.
- Observação: o Security Group da AWS deve manter liberados os IPs confiáveis de casa e empresa para SSH/`8000`/`8001`.
- Observação: o UFW da VPS também precisa permitir os IPs confiáveis para `8000`/`8001`.
- Observação: a Oracle não deve rodar o bot simultaneamente com a AWS usando o mesmo WhatsApp.
